"""Gets the places of the whole world from Overture Maps, as lines of JSON.

    pip install pyarrow==27.0.0 && python scripts/places/fetch.py folder

It reads Overture's public files, without an account. The folder gets a folder for each file that
packPlaces.ts makes of it.
"""

import json
import math
import os
import struct
import sys
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.fs as fs
import pyarrow.parquet as pq

# In degrees, the same as FILE in placeFile.ts.
FILE = 5

# Where people could meet, or what they know a corner by. The rest of Overture's places are
# offices, doctors, or businesses in somebody's home.
KINDS = {
    "arts_and_entertainment",
    "cultural_and_historic",
    "food_and_drink",
    "geographic_entities",
    "lodging",
    "shopping",
    "sports_and_recreation",
}
MORE_KINDS = {
    "college_university",
    "ground_transport_facility_or_service",
    "library",
}
NOT = {"religious_organization", "sport_league", "sport_team", "vehicle_dealer"}

# Overture's own guess that a place is real, from 0 to 1.
SURE_ENOUGH = 0.6

BUCKET = "overturemaps-us-west-2"


def latest_release(files):
    """Overture keeps only the last ones, so no release can be named here."""
    found = files.get_file_info(fs.FileSelector(f"{BUCKET}/release"))
    return max(each.base_name for each in found if each.type == fs.FileType.Directory)


def point(geometry):
    """Longitude and latitude of a point in WKB."""
    order = "<" if geometry[0] == 1 else ">"
    longitude, latitude = struct.unpack(f"{order}2d", geometry[5:21])
    return round(latitude, 5), round(longitude, 5)


def is_for_meeting(kinds):
    return (
        bool(kinds)
        and not NOT.intersection(kinds)
        and (kinds[0] in KINDS or bool(MORE_KINDS.intersection(kinds)))
    )


COLUMNS = ["names.primary", "taxonomy.hierarchy", "confidence", "operating_status", "addresses", "geometry"]


def open_file(path):
    files = fs.S3FileSystem(anonymous=True, region="us-west-2")
    return pq.ParquetFile(path, filesystem=files)


def fetch(job):
    """Writes some row groups of one of Overture's files."""
    path, groups, folder = job
    file = open_file(path)
    count = 0
    for number in groups:
        table = file.read_row_group(number, columns=COLUMNS)
        is_open = pc.invert(
            pc.is_in(
                table["operating_status"],
                value_set=pa.array(["permanently_closed", "temporarily_closed"]),
            )
        )
        table = table.filter(pc.and_(pc.greater_equal(table["confidence"], SURE_ENOUGH), is_open))
        lines = defaultdict(list)
        for place in table.to_pylist():
            name = (place["names"] or {}).get("primary")
            kinds = (place["taxonomy"] or {}).get("hierarchy")
            if not name or not is_for_meeting(kinds):
                continue
            address = (place["addresses"] or [{}])[0]
            latitude, longitude = point(place["geometry"])
            row = [
                name,
                kinds[0],
                round(place["confidence"], 2),
                address.get("freeform") or "",
                address.get("locality") or "",
                address.get("country") or "",
                latitude,
                longitude,
            ]
            part = f"{math.floor(latitude / FILE)}_{math.floor(longitude / FILE)}"
            lines[part].append(json.dumps(row, ensure_ascii=False, separators=(",", ":")))
            count += 1
        for part, rows in lines.items():
            (folder / part).mkdir(parents=True, exist_ok=True)
            # Each process has its own files, so that they don't write into each other's lines.
            with open(folder / part / f"{os.getpid()}.jsonl", "a", encoding="utf-8") as out:
                out.write("\n".join(rows) + "\n")
    return count


def main(folder):
    files = fs.S3FileSystem(anonymous=True, region="us-west-2")
    release = latest_release(files)
    found = files.get_file_info(fs.FileSelector(f"{BUCKET}/release/{release}/theme=places/type=place"))
    jobs = []
    for each in found:
        groups = range(open_file(each.path).metadata.num_row_groups)
        jobs += [(each.path, groups[at : at + 32], folder) for at in range(0, len(groups), 32)]
    # Most of the time goes into waiting for the files.
    with ProcessPoolExecutor(2 * os.cpu_count()) as pool:
        count = sum(pool.map(fetch, jobs))
    print(f"{count} places from Overture's release {release}")
    # Without this, a change in Overture's files could leave everyone without a search.
    if count < 10_000_000:
        sys.exit("That is too few")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
