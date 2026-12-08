CREATE TABLE `brand_assets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`kind` varchar(20) NOT NULL,
	`mime` varchar(40) NOT NULL,
	`data_base64` mediumtext NOT NULL,
	`bytes` int NOT NULL,
	`is_active` int NOT NULL DEFAULT 0,
	`created_at` datetime NOT NULL,
	`created_by` varchar(200) NOT NULL DEFAULT '',
	CONSTRAINT `brand_assets_id` PRIMARY KEY(`id`)
);
