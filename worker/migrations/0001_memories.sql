CREATE TABLE IF NOT EXISTS memory_photos (
 id TEXT PRIMARY KEY, couple_id TEXT NOT NULL, memory_id TEXT NOT NULL,
 uploader_id TEXT NOT NULL, mime_type TEXT NOT NULL,
 size_bytes INTEGER NOT NULL CHECK(size_bytes > 0 AND size_bytes <= 200000),
 width INTEGER NOT NULL CHECK(width BETWEEN 1 AND 1280),
 height INTEGER NOT NULL CHECK(height BETWEEN 1 AND 1280),
 image_blob BLOB NOT NULL CHECK(length(image_blob) = size_bytes),
 created_at INTEGER NOT NULL, reconcile_at INTEGER
);
CREATE INDEX IF NOT EXISTS photos_due ON memory_photos(reconcile_at) WHERE reconcile_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS photos_memory ON memory_photos(couple_id,memory_id);
CREATE TABLE IF NOT EXISTS photo_usage (
 couple_id TEXT PRIMARY KEY, bytes INTEGER NOT NULL, count INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS cap_photos BEFORE INSERT ON memory_photos
WHEN NEW.size_bytes + COALESCE((SELECT bytes FROM photo_usage WHERE couple_id='*'),0)>400000000
BEGIN SELECT RAISE(ABORT,'photo_capacity'); END;
CREATE TRIGGER IF NOT EXISTS count_photo AFTER INSERT ON memory_photos BEGIN
 INSERT INTO photo_usage VALUES(NEW.couple_id, NEW.size_bytes, 1), ('*', NEW.size_bytes, 1)
 ON CONFLICT(couple_id) DO UPDATE SET bytes=bytes+excluded.bytes,count=count+1;
END;
CREATE TRIGGER IF NOT EXISTS uncount_photo AFTER DELETE ON memory_photos BEGIN
 UPDATE photo_usage SET bytes=bytes-OLD.size_bytes,count=count-1 WHERE couple_id IN ('*',OLD.couple_id);
END;
