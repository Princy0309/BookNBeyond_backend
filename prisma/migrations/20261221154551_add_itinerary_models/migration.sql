-- CreateEnum
CREATE TYPE "ItineraryStatus" AS ENUM ('RESERVED', 'CONFIRMED', 'PARTIALLY_FAILED', 'CANCELLED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "LegStatus" AS ENUM ('RESERVED', 'CONFIRMED', 'FAILED', 'SWAPPED', 'CANCELLED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "LegCategory" AS ENUM ('ACCOMMODATION', 'BUS', 'CAB', 'PACKAGE');

-- CreateTable
CREATE TABLE "Itinerary" (
    "id" TEXT NOT NULL,
    "travellerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "idempotencyKey" TEXT,
    "status" "ItineraryStatus" NOT NULL DEFAULT 'RESERVED',
    "totalAmount" INTEGER NOT NULL,
    "refundedAmount" INTEGER NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "paymentRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Itinerary_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItineraryLeg" (
    "id" TEXT NOT NULL,
    "itineraryId" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "category" "LegCategory" NOT NULL,
    "status" "LegStatus" NOT NULL DEFAULT 'RESERVED',
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unitPrice" INTEGER NOT NULL,
    "totalPrice" INTEGER NOT NULL,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "selectedRoomTypeId" TEXT,
    "selectedSeatIds" TEXT[],
    "trackingSessionId" TEXT,
    "failureReason" TEXT,
    "replacesLegId" TEXT,
    "escrowStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ItineraryLeg_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Itinerary_travellerId_status_createdAt_idx" ON "Itinerary"("travellerId", "status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Itinerary_travellerId_idempotencyKey_key" ON "Itinerary"("travellerId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "ItineraryLeg_itineraryId_order_idx" ON "ItineraryLeg"("itineraryId", "order");

-- CreateIndex
CREATE INDEX "ItineraryLeg_vendorId_status_idx" ON "ItineraryLeg"("vendorId", "status");

-- AddForeignKey
ALTER TABLE "Itinerary" ADD CONSTRAINT "Itinerary_travellerId_fkey" FOREIGN KEY ("travellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItineraryLeg" ADD CONSTRAINT "ItineraryLeg_itineraryId_fkey" FOREIGN KEY ("itineraryId") REFERENCES "Itinerary"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItineraryLeg" ADD CONSTRAINT "ItineraryLeg_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
