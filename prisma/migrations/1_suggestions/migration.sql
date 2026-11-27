-- CreateEnum
CREATE TYPE "SuggestionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "suggestion" (
    "code" VARCHAR(12) NOT NULL,
    "placeId" VARCHAR(150) NOT NULL,
    "placeName" VARCHAR(500) NOT NULL,
    "kind" VARCHAR(10) NOT NULL,
    "status" "SuggestionStatus" NOT NULL DEFAULT 'PENDING',
    "note" VARCHAR(500),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "suggestion_pkey" PRIMARY KEY ("code")
);

-- CreateIndex
CREATE INDEX "suggestion_placeId_idx" ON "suggestion"("placeId");
