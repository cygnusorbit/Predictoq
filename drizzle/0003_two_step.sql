ALTER TABLE `users` ADD `totp_secret` varchar(200);--> statement-breakpoint
ALTER TABLE `users` ADD `totp_enabled` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `totp_last_step` int;--> statement-breakpoint
ALTER TABLE `users` ADD `recovery_hashes` varchar(1000);