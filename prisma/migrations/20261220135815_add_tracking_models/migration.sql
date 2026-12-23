-- CreateEnum
CREATE TYPE "TrackingMode" AS ENUM ('BUS', 'CAB');

-- CreateEnum
CREATE TYPE "TrackingStatus" AS ENUM ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CheckpointStatus" AS ENUM ('PENDING', 'CURRENT', 'COMPLETED');

-- CreateTable
CREATE TABLE "TrackingSession" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "bookingRef" TEXT,
    "mode" "TrackingMode" NOT NULL,
    "status" "TrackingStatus" NOT NULL DEFAULT 'SCHEDULED',
    "currentLat" DOUBLE PRECISION,
    "currentLng" DOUBLE PRECISION,
    "etaMinutes" INTEGER,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "escrowReleaseReady" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrackingSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrackingCheckpoint" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "scheduledAt" TIMESTAMP(3),
    "reachedAt" TIMESTAMP(3),
    "status" "CheckpointStatus" NOT NULL DEFAULT 'PENDING',

    CONSTRAINT "TrackingCheckpoint_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TrackingSession_listingId_status_idx" ON "TrackingSession"("listingId", "status");

-- CreateIndex
CREATE INDEX "TrackingSession_vendorId_status_idx" ON "TrackingSession"("vendorId", "status");

-- CreateIndex
CREATE INDEX "TrackingSession_bookingRef_idx" ON "TrackingSession"("bookingRef");

-- CreateIndex
CREATE INDEX "TrackingCheckpoint_sessionId_status_idx" ON "TrackingCheckpoint"("sessionId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "TrackingCheckpoint_sessionId_order_key" ON "TrackingCheckpoint"("sessionId", "order");

-- AddForeignKey
ALTER TABLE "TrackingSession" ADD CONSTRAINT "TrackingSession_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrackingSession" ADD CONSTRAINT "TrackingSession_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "VendorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrackingCheckpoint" ADD CONSTRAINT "TrackingCheckpoint_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "TrackingSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
