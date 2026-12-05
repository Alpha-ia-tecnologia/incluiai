-- CreateIndex
CREATE INDEX "Student_schoolId_idx" ON "Student"("schoolId");

-- CreateIndex
CREATE INDEX "IntersectorReport_studentId_createdAt_idx" ON "IntersectorReport"("studentId", "createdAt");

-- CreateIndex
CREATE INDEX "Material_studentId_createdAt_idx" ON "Material"("studentId", "createdAt");

-- CreateIndex
CREATE INDEX "Plan_studentId_status_idx" ON "Plan"("studentId", "status");

-- CreateIndex
CREATE INDEX "Objective_planId_idx" ON "Objective"("planId");

-- CreateIndex
CREATE INDEX "Activity_studentId_status_idx" ON "Activity"("studentId", "status");

-- CreateIndex
CREATE INDEX "DiaryEntry_studentId_date_idx" ON "DiaryEntry"("studentId", "date");

-- CreateIndex
CREATE INDEX "TimelineEvent_studentId_date_idx" ON "TimelineEvent"("studentId", "date");

-- CreateIndex
CREATE INDEX "FamilyNote_studentId_date_idx" ON "FamilyNote"("studentId", "date");

