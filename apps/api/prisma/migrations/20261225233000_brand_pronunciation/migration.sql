-- The name of the academy is written in two ways. A list that staff have changed stays as it is.
ALTER TABLE "receptionist_settings"
    ALTER COLUMN "pronunciations" SET DEFAULT E'IT LIVE = Ay Ti Layv\niTlive = Ay Ti Layv\nIT = Ay Ti\n3D = uch de';
UPDATE "receptionist_settings"
SET "pronunciations" = E'IT LIVE = Ay Ti Layv\niTlive = Ay Ti Layv\nIT = Ay Ti\n3D = uch de'
WHERE "pronunciations" = E'IT LIVE = Ay Ti Layv\nIT = Ay Ti\n3D = uch de';
