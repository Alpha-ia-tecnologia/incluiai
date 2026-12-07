-- AlterTable
ALTER TABLE "Consent" ADD COLUMN     "therapistGoals" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "GuidanceTrial" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "item" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "byName" TEXT NOT NULL,
    "byRole" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GuidanceTrial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GuidanceRequest" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "authorRole" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "answeredAt" TIMESTAMP(3),

    CONSTRAINT "GuidanceRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GuidanceTrial_reportId_item_key" ON "GuidanceTrial"("reportId", "item");

-- CreateIndex
CREATE INDEX "GuidanceRequest_studentId_createdAt_idx" ON "GuidanceRequest"("studentId", "createdAt");

-- AddForeignKey
ALTER TABLE "GuidanceTrial" ADD CONSTRAINT "GuidanceTrial_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "IntersectorReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GuidanceRequest" ADD CONSTRAINT "GuidanceRequest_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

