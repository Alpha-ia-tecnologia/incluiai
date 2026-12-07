-- AlterTable
ALTER TABLE "Consent" ADD COLUMN     "decidedVia" TEXT NOT NULL DEFAULT 'portal';

-- CreateTable
CREATE TABLE "PaperConsent" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "aiUse" BOOLEAN NOT NULL,
    "therapistLink" BOOLEAN NOT NULL,
    "card" BOOLEAN NOT NULL,
    "guardianName" TEXT NOT NULL,
    "signedAt" TIMESTAMP(3) NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "recordedBy" TEXT NOT NULL,
    "recordedRole" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaperConsent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NetworkSettings" (
    "id" TEXT NOT NULL DEFAULT 'rede',
    "paperConsent" BOOLEAN NOT NULL DEFAULT false,
    "paperConsentBy" TEXT,
    "paperConsentAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NetworkSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PaperConsent_studentId_createdAt_idx" ON "PaperConsent"("studentId", "createdAt");

-- AddForeignKey
ALTER TABLE "PaperConsent" ADD CONSTRAINT "PaperConsent_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

