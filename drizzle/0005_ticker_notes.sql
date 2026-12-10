CREATE TABLE `ticker_notes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`kind` varchar(10) NOT NULL DEFAULT 'tip',
	`text_en` varchar(200) NOT NULL,
	`text_th` varchar(400) NOT NULL DEFAULT '',
	`enabled` int NOT NULL DEFAULT 1,
	`requires` varchar(20) NOT NULL DEFAULT '',
	`starts_on` date,
	`ends_on` date,
	`sort_order` int NOT NULL DEFAULT 0,
	`updated_at` datetime NOT NULL,
	`updated_by` varchar(200) NOT NULL DEFAULT '',
	CONSTRAINT `ticker_notes_id` PRIMARY KEY(`id`)
);
