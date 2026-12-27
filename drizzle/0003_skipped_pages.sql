CREATE TABLE "skipped_pages" (
	"adapter" text NOT NULL,
	"board" text NOT NULL,
	"external_id" text NOT NULL,
	"read_on" date NOT NULL,
	CONSTRAINT "skipped_pages_adapter_board_external_id_pk" PRIMARY KEY("adapter","board","external_id")
);
