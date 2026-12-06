-- AlterTable
ALTER TABLE "Activity" ADD COLUMN     "adjustedAt" TIMESTAMP(3),
ADD COLUMN     "adjustedBy" TEXT,
ADD COLUMN     "lessonTopic" TEXT,
ADD COLUMN     "original" TEXT;

