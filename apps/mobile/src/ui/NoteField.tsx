import { PlainField } from "./Field.tsx"

/** A few lines in someone's own words, under a list of choices. */
export const NoteField = ({
  label,
  value,
  onChange,
  maxLength,
}: {
  label: string
  value: string
  onChange: (text: string) => void
  maxLength: number
}) => (
  <PlainField
    accessibilityLabel={label}
    placeholder={label}
    multiline
    value={value}
    onChangeText={onChange}
    maxLength={maxLength}
    style={{ minHeight: 120, marginTop: 18 }}
  />
)
