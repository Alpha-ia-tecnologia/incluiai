-- AlterTable
ALTER TABLE "Objective" ADD COLUMN     "stepSupport" INTEGER;

-- CreateTable
CREATE TABLE "ObjectiveStep" (
    "id" TEXT NOT NULL,
    "objectiveId" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "fromLevel" INTEGER NOT NULL,
    "toLevel" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "authorRole" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ObjectiveStep_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ObjectiveStep_objectiveId_createdAt_idx" ON "ObjectiveStep"("objectiveId", "createdAt");

-- AddForeignKey
ALTER TABLE "ObjectiveStep" ADD CONSTRAINT "ObjectiveStep_objectiveId_fkey" FOREIGN KEY ("objectiveId") REFERENCES "Objective"("id") ON DELETE CASCADE ON UPDATE CASCADE;

