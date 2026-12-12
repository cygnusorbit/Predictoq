CREATE TABLE `game_bot_entries` (
	`id` int AUTO_INCREMENT NOT NULL,
	`bot_id` int NOT NULL,
	`draw_date` date NOT NULL,
	`numbers` varchar(200) NOT NULL,
	`locked_at` datetime NOT NULL,
	`points` int,
	`scored_at` datetime,
	CONSTRAINT `game_bot_entries_id` PRIMARY KEY(`id`),
	CONSTRAINT `uniq_game_bot_entry` UNIQUE(`bot_id`,`draw_date`)
);
--> statement-breakpoint
CREATE TABLE `game_bots` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`game` varchar(20) NOT NULL,
	`name` varchar(40) NOT NULL,
	`strategy` varchar(16) NOT NULL,
	`param` varchar(8),
	`active` int NOT NULL DEFAULT 1,
	`created_at` datetime NOT NULL,
	CONSTRAINT `game_bots_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `game_entries` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`game` varchar(20) NOT NULL,
	`kind` varchar(12) NOT NULL,
	`draw_date` date NOT NULL,
	`calls` varchar(200) NOT NULL,
	`locked_at` datetime NOT NULL,
	`points` int,
	`detail` text,
	`scored_at` datetime,
	CONSTRAINT `game_entries_id` PRIMARY KEY(`id`),
	CONSTRAINT `uniq_game_entry` UNIQUE(`user_id`,`game`,`kind`,`draw_date`)
);
--> statement-breakpoint
CREATE TABLE `game_profiles` (
	`user_id` int NOT NULL,
	`display_name` varchar(30),
	`show_in_league` int NOT NULL DEFAULT 0,
	CONSTRAINT `game_profiles_user_id` PRIMARY KEY(`user_id`)
);
--> statement-breakpoint
CREATE INDEX `idx_game_bot_entry_date` ON `game_bot_entries` (`draw_date`);--> statement-breakpoint
CREATE INDEX `idx_game_bot_user` ON `game_bots` (`user_id`,`game`);--> statement-breakpoint
CREATE INDEX `idx_game_entry_draw` ON `game_entries` (`game`,`draw_date`);