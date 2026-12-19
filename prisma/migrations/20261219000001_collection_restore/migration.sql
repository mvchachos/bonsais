CREATE TABLE "CollectionRestore" (
    "id" UUID PRIMARY KEY,
    "userId" UUID NOT NULL UNIQUE REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "manifest" BYTEA NOT NULL,
    "overwrite" BOOLEAN NOT NULL,
    "total" INTEGER NOT NULL,
    "received" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'uploading',
    "retryAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "RestorePart" (
    "restoreId" UUID NOT NULL REFERENCES "CollectionRestore"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "photoId" UUID NOT NULL,
    "pathname" TEXT,
    PRIMARY KEY ("restoreId", "photoId")
);
