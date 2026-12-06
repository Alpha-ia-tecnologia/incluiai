-- AlterTable
ALTER TABLE "Objective" ADD COLUMN     "dueAt" TIMESTAMP(3),
ADD COLUMN     "followedBy" TEXT NOT NULL DEFAULT 'ambos';

