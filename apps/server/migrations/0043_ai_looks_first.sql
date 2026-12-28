-- On the test server the AI decides about new photos from now on, whatever was chosen before.
DELETE FROM test_settings WHERE name = 'whoLooks';
