CREATE TABLE `consents` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`document` varchar(30) NOT NULL,
	`version` varchar(20) NOT NULL,
	`accepted_at` datetime NOT NULL,
	CONSTRAINT `consents_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `user_identities` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`provider` varchar(20) NOT NULL,
	`provider_user_id` varchar(200) NOT NULL,
	`linked_at` datetime NOT NULL,
	CONSTRAINT `user_identities_id` PRIMARY KEY(`id`),
	CONSTRAINT `uniq_identity` UNIQUE(`provider`,`provider_user_id`)
);
--> statement-breakpoint
ALTER TABLE `users` MODIFY COLUMN `email` varchar(200);--> statement-breakpoint
CREATE INDEX `idx_consent_user` ON `consents` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_identity_user` ON `user_identities` (`user_id`);