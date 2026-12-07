-- AlterTable
ALTER TABLE "Material" ADD COLUMN     "familyOpenedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "FamilyNote" ADD COLUMN     "reply" TEXT,
ADD COLUMN     "seenAt" TIMESTAMP(3),
ADD COLUMN     "seenBy" TEXT;

-- AlterTable
ALTER TABLE "FamilyCheckIn" ADD COLUMN     "reply" TEXT,
ADD COLUMN     "seenAt" TIMESTAMP(3),
ADD COLUMN     "seenBy" TEXT;

-- CreateTable
CREATE TABLE "SchoolMessage" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "meetingAt" TIMESTAMP(3),
    "place" TEXT,
    "authorId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "authorRole" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "canceledAt" TIMESTAMP(3),
    "answer" TEXT,
    "answeredAt" TIMESTAMP(3),
    "answeredBy" TEXT,

    CONSTRAINT "SchoolMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SchoolMessage_studentId_createdAt_idx" ON "SchoolMessage"("studentId", "createdAt");

-- AddForeignKey
ALTER TABLE "SchoolMessage" ADD CONSTRAINT "SchoolMessage_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

