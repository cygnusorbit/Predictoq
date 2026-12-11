CREATE TABLE `my_numbers` (
	`user_id` int NOT NULL,
	`list_key` varchar(80) NOT NULL,
	`items` text NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `my_numbers_user_id_list_key_pk` PRIMARY KEY(`user_id`,`list_key`)
);
