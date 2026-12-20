-- CreateEnum
CREATE TYPE "ListingType" AS ENUM ('ACCOMMODATION', 'BUS', 'CAB', 'PACKAGE');

-- CreateTable
CREATE TABLE "Listing" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "type" "ListingType" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "addressLine" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "basePrice" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "ratingAvg" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "reviewCount" INTEGER NOT NULL DEFAULT 0,
    "images" TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Listing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccommodationDetail" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "accommodationType" TEXT NOT NULL,
    "checkInTime" TEXT NOT NULL DEFAULT '14:00',
    "checkOutTime" TEXT NOT NULL DEFAULT '11:00',
    "amenities" TEXT[],

    CONSTRAINT "AccommodationDetail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoomType" (
    "id" TEXT NOT NULL,
    "accommodationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "totalRooms" INTEGER NOT NULL,
    "pricePerNight" INTEGER NOT NULL,
    "amenities" TEXT[],

    CONSTRAINT "RoomType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusSchedule" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "operatorName" TEXT NOT NULL,
    "busType" TEXT NOT NULL,
    "sourceCity" TEXT NOT NULL,
    "destinationCity" TEXT NOT NULL,
    "departureTime" TIMESTAMP(3) NOT NULL,
    "arrivalTime" TIMESTAMP(3) NOT NULL,
    "totalSeats" INTEGER NOT NULL,
    "availableSeats" INTEGER NOT NULL,
    "amenities" TEXT[],

    CONSTRAINT "BusSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusSeat" (
    "id" TEXT NOT NULL,
    "busScheduleId" TEXT NOT NULL,
    "seatNumber" TEXT NOT NULL,
    "seatClass" TEXT NOT NULL DEFAULT 'STANDARD',
    "price" INTEGER NOT NULL,
    "isBooked" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "BusSeat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CabService" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "vehicleType" TEXT NOT NULL,
    "vehicleModel" TEXT,
    "seatingCapacity" INTEGER NOT NULL,
    "baseFare" INTEGER NOT NULL,
    "perKmRate" INTEGER NOT NULL,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "CabService_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TourPackage" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "sourceCity" TEXT NOT NULL,
    "destinationCity" TEXT NOT NULL,
    "durationDays" INTEGER NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "maxGroupSize" INTEGER NOT NULL,
    "bookedCount" INTEGER NOT NULL DEFAULT 0,
    "pricePerPerson" INTEGER NOT NULL,
    "inclusions" TEXT[],
    "itinerary" JSONB NOT NULL,

    CONSTRAINT "TourPackage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Listing_type_isActive_city_basePrice_idx" ON "Listing"("type", "isActive", "city", "basePrice");

-- CreateIndex
CREATE INDEX "Listing_isActive_ratingAvg_idx" ON "Listing"("isActive", "ratingAvg");

-- CreateIndex
CREATE INDEX "Listing_vendorId_isActive_idx" ON "Listing"("vendorId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "AccommodationDetail_listingId_key" ON "AccommodationDetail"("listingId");

-- CreateIndex
CREATE INDEX "RoomType_accommodationId_capacity_pricePerNight_idx" ON "RoomType"("accommodationId", "capacity", "pricePerNight");

-- CreateIndex
CREATE UNIQUE INDEX "BusSchedule_listingId_key" ON "BusSchedule"("listingId");

-- CreateIndex
CREATE INDEX "BusSchedule_sourceCity_destinationCity_departureTime_idx" ON "BusSchedule"("sourceCity", "destinationCity", "departureTime");

-- CreateIndex
CREATE INDEX "BusSeat_busScheduleId_isBooked_idx" ON "BusSeat"("busScheduleId", "isBooked");

-- CreateIndex
CREATE UNIQUE INDEX "BusSeat_busScheduleId_seatNumber_key" ON "BusSeat"("busScheduleId", "seatNumber");

-- CreateIndex
CREATE UNIQUE INDEX "CabService_listingId_key" ON "CabService"("listingId");

-- CreateIndex
CREATE INDEX "CabService_seatingCapacity_isAvailable_idx" ON "CabService"("seatingCapacity", "isAvailable");

-- CreateIndex
CREATE UNIQUE INDEX "TourPackage_listingId_key" ON "TourPackage"("listingId");

-- CreateIndex
CREATE INDEX "TourPackage_sourceCity_destinationCity_startDate_idx" ON "TourPackage"("sourceCity", "destinationCity", "startDate");

-- AddForeignKey
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "VendorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccommodationDetail" ADD CONSTRAINT "AccommodationDetail_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomType" ADD CONSTRAINT "RoomType_accommodationId_fkey" FOREIGN KEY ("accommodationId") REFERENCES "AccommodationDetail"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusSchedule" ADD CONSTRAINT "BusSchedule_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusSeat" ADD CONSTRAINT "BusSeat_busScheduleId_fkey" FOREIGN KEY ("busScheduleId") REFERENCES "BusSchedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CabService" ADD CONSTRAINT "CabService_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TourPackage" ADD CONSTRAINT "TourPackage_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;
