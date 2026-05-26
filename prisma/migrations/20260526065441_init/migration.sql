-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "login" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "passwordSalt" TEXT NOT NULL,
    "baselinkerLogin" TEXT,
    "permissionLevel" TEXT[] DEFAULT ARRAY['user']::TEXT[],
    "createdAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(6) NOT NULL,
    "departmentId" UUID,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "sid" TEXT NOT NULL,
    "sessionId" UUID NOT NULL DEFAULT gen_random_uuid(),
    "data" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "signInUserAgent" TEXT,
    "signInIpAddress" TEXT,
    "lastUserAgent" TEXT,
    "lastIpAddress" TEXT,
    "firstAccessed" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAccessed" TIMESTAMP(6) NOT NULL,
    "sudoModeActivated" TIMESTAMP(6),
    "sudoModeExpires" TIMESTAMP(6),
    "userId" UUID,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PackedOrder" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "baselinkerID" TEXT NOT NULL,
    "startedPacking" TIMESTAMP(3),
    "isPacked" BOOLEAN NOT NULL DEFAULT true,
    "carrierCode" TEXT,
    "packingLocation" TEXT,
    "userId" UUID,
    "createdAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(6) NOT NULL,

    CONSTRAINT "PackedOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportedShortage" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "worker" TEXT NOT NULL,
    "productSku" TEXT NOT NULL,
    "reportedShortages" INTEGER NOT NULL,
    "department" TEXT NOT NULL DEFAULT 'Brak grupy',
    "departmentSign" TEXT,
    "createdAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportedShortage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Department" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "gid" INTEGER NOT NULL,
    "sign" TEXT NOT NULL,
    "createdAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(6) NOT NULL,

    CONSTRAINT "Department_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_login_key" ON "User"("login");

-- CreateIndex
CREATE INDEX "User_login_id_idx" ON "User"("login", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Session_sid_key" ON "Session"("sid");

-- CreateIndex
CREATE UNIQUE INDEX "Session_sessionId_key" ON "Session"("sessionId");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "PackedOrder_id_baselinkerID_idx" ON "PackedOrder"("id", "baselinkerID");

-- CreateIndex
CREATE INDEX "ReportedShortage_id_createdAt_productSku_worker_idx" ON "ReportedShortage"("id", "createdAt", "productSku", "worker");

-- CreateIndex
CREATE INDEX "Department_id_name_gid_sign_idx" ON "Department"("id", "name", "gid", "sign");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PackedOrder" ADD CONSTRAINT "PackedOrder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
