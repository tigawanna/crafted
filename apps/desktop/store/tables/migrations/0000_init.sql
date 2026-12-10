CREATE TABLE `application_answer` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`question` text DEFAULT '' NOT NULL,
	`answer` text DEFAULT '' NOT NULL,
	`resume_id` text,
	`job_id` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`searchable_text` text DEFAULT '' NOT NULL,
	`embedding` blob,
	`embedding_model` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `application_answer_userId_idx` ON `application_answer` (`user_id`);--> statement-breakpoint
CREATE INDEX `application_answer_userId_updatedAt_idx` ON `application_answer` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `application_answer_jobId_idx` ON `application_answer` (`job_id`);--> statement-breakpoint
CREATE INDEX `application_answer_resumeId_idx` ON `application_answer` (`resume_id`);--> statement-breakpoint
CREATE TABLE `assistant_skill` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`name` text DEFAULT '' NOT NULL,
	`body` text DEFAULT '' NOT NULL,
	`scopes` text NOT NULL,
	`is_default` integer DEFAULT false NOT NULL,
	`builtin_key` text,
	`searchable_text` text DEFAULT '' NOT NULL,
	`embedding` blob,
	`embedding_model` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `assistant_skill_userId_idx` ON `assistant_skill` (`user_id`);--> statement-breakpoint
CREATE INDEX `assistant_skill_userId_updatedAt_idx` ON `assistant_skill` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `cover_letter` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`title` text DEFAULT '' NOT NULL,
	`body` text DEFAULT '' NOT NULL,
	`resume_id` text,
	`job_id` text,
	`searchable_text` text DEFAULT '' NOT NULL,
	`embedding` blob,
	`embedding_model` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `cover_letter_userId_idx` ON `cover_letter` (`user_id`);--> statement-breakpoint
CREATE INDEX `cover_letter_userId_updatedAt_idx` ON `cover_letter` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `cover_letter_resumeId_idx` ON `cover_letter` (`resume_id`);--> statement-breakpoint
CREATE TABLE `job` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`company` text NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`description` text NOT NULL,
	`url` text DEFAULT '' NOT NULL,
	`location` text DEFAULT '' NOT NULL,
	`pay_rate` text DEFAULT '' NOT NULL,
	`hourly_min_cents` integer,
	`hourly_max_cents` integer,
	`pay_basis` text,
	`status` text DEFAULT 'saved' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`applied_at` integer,
	`searchable_text` text DEFAULT '' NOT NULL,
	`embedding` blob,
	`embedding_model` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `job_userId_idx` ON `job` (`user_id`);--> statement-breakpoint
CREATE INDEX `job_userId_updatedAt_idx` ON `job` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `job_status_idx` ON `job` (`status`);--> statement-breakpoint
CREATE TABLE `resume` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`full_name` text DEFAULT '' NOT NULL,
	`headline` text DEFAULT '' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`job_id` text,
	`template_id` text DEFAULT 'classic' NOT NULL,
	`layout` text,
	`searchable_text` text DEFAULT '' NOT NULL,
	`embedding` blob,
	`embedding_model` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `resume_userId_idx` ON `resume` (`user_id`);--> statement-breakpoint
CREATE INDEX `resume_updatedAt_idx` ON `resume` (`updated_at`);--> statement-breakpoint
CREATE INDEX `resume_jobId_idx` ON `resume` (`job_id`);--> statement-breakpoint
CREATE TABLE `resume_ai_chat` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`resume_id` text NOT NULL,
	`messages` text DEFAULT '[]' NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`resume_id`) REFERENCES `resume`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `resume_ai_chat_userId_idx` ON `resume_ai_chat` (`user_id`);--> statement-breakpoint
CREATE INDEX `resume_ai_chat_resumeId_idx` ON `resume_ai_chat` (`resume_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `resume_ai_chat_userId_resumeId_idx` ON `resume_ai_chat` (`user_id`,`resume_id`);--> statement-breakpoint
CREATE TABLE `resume_ai_conversation` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`resume_id` text NOT NULL,
	`title` text,
	`model` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`resume_id`) REFERENCES `resume`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `resume_ai_conversation_userId_idx` ON `resume_ai_conversation` (`user_id`);--> statement-breakpoint
CREATE INDEX `resume_ai_conversation_resumeId_idx` ON `resume_ai_conversation` (`resume_id`);--> statement-breakpoint
CREATE INDEX `resume_ai_conversation_userId_updatedAt_idx` ON `resume_ai_conversation` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `resume_ai_conversation_userId_resumeId_idx` ON `resume_ai_conversation` (`user_id`,`resume_id`);--> statement-breakpoint
CREATE TABLE `resume_ai_message` (
	`id` text PRIMARY KEY NOT NULL,
	`message_id` text NOT NULL,
	`conversation_id` text NOT NULL,
	`role` text NOT NULL,
	`position` integer NOT NULL,
	`text_content` text DEFAULT '' NOT NULL,
	`parts` text DEFAULT '[]' NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`conversation_id`) REFERENCES `resume_ai_conversation`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `resume_ai_message_conversationId_idx` ON `resume_ai_message` (`conversation_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `resume_ai_message_conversationId_position_idx` ON `resume_ai_message` (`conversation_id`,`position`);--> statement-breakpoint
CREATE UNIQUE INDEX `resume_ai_message_conversationId_messageId_idx` ON `resume_ai_message` (`conversation_id`,`message_id`);--> statement-breakpoint
CREATE TABLE `resume_certification` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`issuer` text DEFAULT '' NOT NULL,
	`date` text DEFAULT '' NOT NULL,
	`url` text DEFAULT '' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`searchable_text` text DEFAULT '' NOT NULL,
	`embedding` blob,
	`embedding_model` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`user_id` text
);
--> statement-breakpoint
CREATE INDEX `resume_certification_userId_idx` ON `resume_certification` (`user_id`);--> statement-breakpoint
CREATE TABLE `resume_contact` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`value` text NOT NULL,
	`label` text DEFAULT '' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`searchable_text` text DEFAULT '' NOT NULL,
	`embedding` blob,
	`embedding_model` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`user_id` text
);
--> statement-breakpoint
CREATE INDEX `resume_contact_userId_idx` ON `resume_contact` (`user_id`);--> statement-breakpoint
CREATE TABLE `resume_education` (
	`id` text PRIMARY KEY NOT NULL,
	`school` text NOT NULL,
	`degree` text DEFAULT '' NOT NULL,
	`field` text DEFAULT '' NOT NULL,
	`start_date` text DEFAULT '' NOT NULL,
	`end_date` text DEFAULT '' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`searchable_text` text DEFAULT '' NOT NULL,
	`embedding` blob,
	`embedding_model` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`user_id` text
);
--> statement-breakpoint
CREATE INDEX `resume_education_userId_idx` ON `resume_education` (`user_id`);--> statement-breakpoint
CREATE TABLE `resume_education_bullet` (
	`id` text PRIMARY KEY NOT NULL,
	`education_id` text NOT NULL,
	`text` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`searchable_text` text DEFAULT '' NOT NULL,
	`embedding` blob,
	`embedding_model` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`education_id`) REFERENCES `resume_education`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `resume_education_bullet_educationId_idx` ON `resume_education_bullet` (`education_id`);--> statement-breakpoint
CREATE TABLE `resume_experience` (
	`id` text PRIMARY KEY NOT NULL,
	`company` text NOT NULL,
	`role` text NOT NULL,
	`start_date` text DEFAULT '' NOT NULL,
	`end_date` text DEFAULT '' NOT NULL,
	`location` text DEFAULT '' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`searchable_text` text DEFAULT '' NOT NULL,
	`embedding` blob,
	`embedding_model` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`user_id` text
);
--> statement-breakpoint
CREATE INDEX `resume_experience_userId_idx` ON `resume_experience` (`user_id`);--> statement-breakpoint
CREATE TABLE `resume_experience_bullet` (
	`id` text PRIMARY KEY NOT NULL,
	`experience_id` text NOT NULL,
	`text` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`searchable_text` text DEFAULT '' NOT NULL,
	`embedding` blob,
	`embedding_model` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`experience_id`) REFERENCES `resume_experience`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `resume_exp_bullet_experienceId_idx` ON `resume_experience_bullet` (`experience_id`);--> statement-breakpoint
CREATE TABLE `resume_language` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`proficiency` text DEFAULT '' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`searchable_text` text DEFAULT '' NOT NULL,
	`embedding` blob,
	`embedding_model` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`user_id` text
);
--> statement-breakpoint
CREATE INDEX `resume_language_userId_idx` ON `resume_language` (`user_id`);--> statement-breakpoint
CREATE TABLE `resume_link` (
	`id` text PRIMARY KEY NOT NULL,
	`label` text NOT NULL,
	`url` text NOT NULL,
	`icon` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`searchable_text` text DEFAULT '' NOT NULL,
	`embedding` blob,
	`embedding_model` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`user_id` text
);
--> statement-breakpoint
CREATE INDEX `resume_link_userId_idx` ON `resume_link` (`user_id`);--> statement-breakpoint
CREATE TABLE `resume_note` (
	`id` text PRIMARY KEY NOT NULL,
	`label` text DEFAULT 'Notes' NOT NULL,
	`text` text DEFAULT '' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`searchable_text` text DEFAULT '' NOT NULL,
	`embedding` blob,
	`embedding_model` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`user_id` text
);
--> statement-breakpoint
CREATE INDEX `resume_note_userId_idx` ON `resume_note` (`user_id`);--> statement-breakpoint
CREATE TABLE `resume_project` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`url` text DEFAULT '' NOT NULL,
	`homepage_url` text DEFAULT '' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`tech` text DEFAULT '[]' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`searchable_text` text DEFAULT '' NOT NULL,
	`embedding` blob,
	`embedding_model` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`user_id` text
);
--> statement-breakpoint
CREATE INDEX `resume_project_userId_idx` ON `resume_project` (`user_id`);--> statement-breakpoint
CREATE TABLE `resume_skill` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`name` text NOT NULL,
	`level` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`searchable_text` text DEFAULT '' NOT NULL,
	`embedding` blob,
	`embedding_model` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `resume_skill_userId_idx` ON `resume_skill` (`user_id`);--> statement-breakpoint
CREATE TABLE `resume_skill_group` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`searchable_text` text DEFAULT '' NOT NULL,
	`embedding` blob,
	`embedding_model` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`user_id` text
);
--> statement-breakpoint
CREATE INDEX `resume_skill_group_userId_idx` ON `resume_skill_group` (`user_id`);--> statement-breakpoint
CREATE TABLE `resume_summary` (
	`id` text PRIMARY KEY NOT NULL,
	`text` text DEFAULT '' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`searchable_text` text DEFAULT '' NOT NULL,
	`embedding` blob,
	`embedding_model` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`user_id` text
);
--> statement-breakpoint
CREATE INDEX `resume_summary_userId_idx` ON `resume_summary` (`user_id`);--> statement-breakpoint
CREATE TABLE `resume_talk` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`event` text DEFAULT '' NOT NULL,
	`date` text DEFAULT '' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`links` text DEFAULT '[]' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`searchable_text` text DEFAULT '' NOT NULL,
	`embedding` blob,
	`embedding_model` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`user_id` text
);
--> statement-breakpoint
CREATE INDEX `resume_talk_userId_idx` ON `resume_talk` (`user_id`);--> statement-breakpoint
CREATE TABLE `resume_volunteer` (
	`id` text PRIMARY KEY NOT NULL,
	`organization` text NOT NULL,
	`role` text DEFAULT '' NOT NULL,
	`start_date` text DEFAULT '' NOT NULL,
	`end_date` text DEFAULT '' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`searchable_text` text DEFAULT '' NOT NULL,
	`embedding` blob,
	`embedding_model` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`user_id` text
);
--> statement-breakpoint
CREATE INDEX `resume_volunteer_userId_idx` ON `resume_volunteer` (`user_id`);--> statement-breakpoint
CREATE TABLE `saved_project` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`url` text NOT NULL,
	`homepage_url` text DEFAULT '' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`tech` text DEFAULT '[]' NOT NULL,
	`searchable_text` text NOT NULL,
	`embedding` blob,
	`embedding_dimensions` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `saved_project_userId_idx` ON `saved_project` (`user_id`);--> statement-breakpoint
CREATE INDEX `saved_project_userId_updatedAt_idx` ON `saved_project` (`user_id`,`updated_at`);