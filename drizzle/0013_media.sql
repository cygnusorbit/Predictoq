CREATE TABLE `media` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(120) NOT NULL,
	`alt` varchar(300) NOT NULL DEFAULT '',
	`mime` varchar(40) NOT NULL,
	`data_base64` mediumtext NOT NULL,
	`bytes` int NOT NULL,
	`width` int,
	`height` int,
	`created_at` datetime NOT NULL,
	`created_by` varchar(200) NOT NULL DEFAULT '',
	CONSTRAINT `media_id` PRIMARY KEY(`id`)
);
