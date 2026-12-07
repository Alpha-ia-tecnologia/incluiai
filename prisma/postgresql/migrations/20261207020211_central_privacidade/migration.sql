-- AlterTable
ALTER TABLE "NetworkSettings" ADD COLUMN     "dpoEmail" TEXT,
ADD COLUMN     "dpoName" TEXT,
ADD COLUMN     "dpoPhone" TEXT,
ADD COLUMN     "guardYears" INTEGER,
ADD COLUMN     "privacyAt" TIMESTAMP(3),
ADD COLUMN     "privacyBy" TEXT,
ADD COLUMN     "privacyNotice" TEXT,
ADD COLUMN     "requestDays" INTEGER NOT NULL DEFAULT 15;

-- CreateTable
CREATE TABLE "PrivacyRequest" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "text" TEXT,
    "status" TEXT NOT NULL DEFAULT 'aberto',
    "dueAt" TIMESTAMP(3) NOT NULL,
    "authorId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "answer" TEXT,
    "answeredAt" TIMESTAMP(3),
    "answeredBy" TEXT,
    "answeredRole" TEXT,

    CONSTRAINT "PrivacyRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataElimination" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "schoolName" TEXT NOT NULL,
    "exitAt" TIMESTAMP(3) NOT NULL,
    "guardYears" INTEGER NOT NULL,
    "doneBy" TEXT NOT NULL,
    "doneRole" TEXT NOT NULL,
    "doneAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DataElimination_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PrivacyRequest_studentId_createdAt_idx" ON "PrivacyRequest"("studentId", "createdAt");

-- CreateIndex
CREATE INDEX "PrivacyRequest_status_dueAt_idx" ON "PrivacyRequest"("status", "dueAt");

-- CreateIndex
CREATE INDEX "DataElimination_doneAt_idx" ON "DataElimination"("doneAt");

-- AddForeignKey
ALTER TABLE "PrivacyRequest" ADD CONSTRAINT "PrivacyRequest_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

