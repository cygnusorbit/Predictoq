CREATE TABLE `audit_log` (
	`id` int AUTO_INCREMENT NOT NULL,
	`at` datetime NOT NULL,
	`actor` varchar(200) NOT NULL,
	`action` varchar(60) NOT NULL,
	`target` varchar(200) NOT NULL DEFAULT '',
	`detail` text,
	CONSTRAINT `audit_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`setting_key` varchar(100) NOT NULL,
	`value` varchar(500) NOT NULL,
	`admin_default` varchar(500),
	`updated_at` datetime NOT NULL,
	`updated_by` varchar(200) NOT NULL DEFAULT '',
	CONSTRAINT `settings_setting_key` PRIMARY KEY(`setting_key`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`email` varchar(200) NOT NULL,
	`name` varchar(120) NOT NULL DEFAULT '',
	`role` varchar(20) NOT NULL DEFAULT 'customer',
	`status` varchar(20) NOT NULL DEFAULT 'active',
	`password_hash` varchar(300),
	`created_at` datetime NOT NULL,
	`last_login_at` datetime,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE INDEX `idx_audit_at` ON `audit_log` (`at`);