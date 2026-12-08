ALTER TABLE plays ADD COLUMN gift_box TEXT CHECK (gift_box IN ('red', 'green', 'cream'));
