-- CreateTable
CREATE TABLE "Meeting" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "participants" TEXT NOT NULL,
    "agreed" TEXT NOT NULL,
    "nextStep" TEXT,
    "nextOwner" TEXT,
    "nextOwnerId" TEXT,
    "nextDue" TIMESTAMP(3),
    "doneAt" TIMESTAMP(3),
    "doneBy" TEXT,
    "shared" BOOLEAN NOT NULL DEFAULT false,
    "messageId" TEXT,
    "authorId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "authorRole" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Meeting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Meeting_messageId_key" ON "Meeting"("messageId");

-- CreateIndex
CREATE INDEX "Meeting_studentId_date_idx" ON "Meeting"("studentId", "date");

-- CreateIndex
CREATE INDEX "Meeting_nextOwnerId_doneAt_idx" ON "Meeting"("nextOwnerId", "doneAt");

-- AddForeignKey
ALTER TABLE "Meeting" ADD CONSTRAINT "Meeting_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

