ALTER TABLE "Photo" ADD COLUMN "cover" BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX "Photo_one_cover" ON "Photo" ("bonsaiId") WHERE "cover";

CREATE TABLE "BlobCleanup" (
    "pathname" TEXT PRIMARY KEY,
    "dueAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "BlobCleanup_dueAt_idx" ON "BlobCleanup" ("dueAt");

-- Include cascades from deleting a tree or account, in the same transaction.
CREATE FUNCTION enqueue_photo_cleanup() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO "BlobCleanup" ("pathname") VALUES (OLD."pathname");
    RETURN OLD;
END;
$$;

CREATE TRIGGER photo_deleted AFTER DELETE ON "Photo"
FOR EACH ROW EXECUTE FUNCTION enqueue_photo_cleanup();
