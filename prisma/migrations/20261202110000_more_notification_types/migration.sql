-- A new ride request tells drivers on shift; a driver's emergency tells admins and other drivers on shift;
-- a driver giving a ride back tells the student.
ALTER TYPE "NotificationType" ADD VALUE 'ride_requested';
ALTER TYPE "NotificationType" ADD VALUE 'emergency';
ALTER TYPE "NotificationType" ADD VALUE 'ride_returned';
