-- Rooms: the table existed since Phase 01 without any code that wrote to it. It now holds what staff change about a room.
ALTER TABLE "rooms" RENAME COLUMN "sceneId" TO "roomKey";
ALTER INDEX "rooms_sceneId_key" RENAME TO "rooms_roomKey_key";
ALTER TABLE "rooms" ALTER COLUMN "title" DROP NOT NULL;
ALTER TABLE "rooms"
    ADD COLUMN "explanation" JSONB,
    ADD COLUMN "guideX" DOUBLE PRECISION,
    ADD COLUMN "guideZ" DOUBLE PRECISION,
    ADD COLUMN "tourPosition" INTEGER;

-- AlterTable
ALTER TABLE "receptionist_settings"
    ADD COLUMN "defaultLocale" TEXT NOT NULL DEFAULT 'uz',
    ADD COLUMN "voiceId" TEXT NOT NULL DEFAULT '',
    ADD COLUMN "voiceSpeed" DOUBLE PRECISION NOT NULL DEFAULT 1,
    ADD COLUMN "voiceStability" DOUBLE PRECISION NOT NULL DEFAULT 0.5;
