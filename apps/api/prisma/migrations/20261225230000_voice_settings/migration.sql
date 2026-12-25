-- AlterTable
ALTER TABLE "receptionist_settings"
    ADD COLUMN "voiceModel" TEXT NOT NULL DEFAULT '',
    ADD COLUMN "voiceSimilarity" DOUBLE PRECISION NOT NULL DEFAULT 0.75,
    ADD COLUMN "voiceStyle" DOUBLE PRECISION NOT NULL DEFAULT 0,
    ADD COLUMN "pronunciations" TEXT NOT NULL DEFAULT E'IT LIVE = Ay Ti Layv\nIT = Ay Ti\n3D = uch de',
    ADD COLUMN "subtitles" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "tourSpeech" TEXT NOT NULL DEFAULT 'auto',
    ADD COLUMN "greeting" JSONB,
    ADD COLUMN "speechCacheDays" INTEGER NOT NULL DEFAULT 90,
    ADD COLUMN "speechEdition" INTEGER NOT NULL DEFAULT 0;
