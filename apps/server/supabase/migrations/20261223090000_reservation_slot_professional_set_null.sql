-- Admins can now delete a healthcare professional permanently (deleteHealthcareProfessional, PR #497),
-- for a person's request to erase their data. Every other table that points at hps cascades or sets null,
-- but the legacy "ReservationSlot".hp_id has no ON DELETE action, so one old slot would block the
-- delete. Nothing reads that table any more; the slot keeps its row and loses the professional.

ALTER TABLE "public"."ReservationSlot"
    DROP CONSTRAINT IF EXISTS "ReservationSlot_hp_id_fkey";

ALTER TABLE "public"."ReservationSlot"
    ADD CONSTRAINT "ReservationSlot_hp_id_fkey" FOREIGN KEY ("hp_id")
    REFERENCES "public"."hps" ("id") ON UPDATE CASCADE ON DELETE SET NULL;
