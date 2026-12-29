CREATE TABLE "mesas" (
	"id" serial PRIMARY KEY NOT NULL,
	"apodo" varchar(30) NOT NULL,
	"capacidad" smallint NOT NULL,
	"estado" varchar(20) DEFAULT 'LIBRE' NOT NULL,
	"union_id" integer,
	"orden_visual" integer DEFAULT 0 NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mesas_apodo_no_vacio" CHECK (length(trim("mesas"."apodo")) > 0),
	CONSTRAINT "mesas_capacidad_valida" CHECK ("mesas"."capacidad" between 1 and 30),
	CONSTRAINT "mesas_estado_valido" CHECK ("mesas"."estado" in ('LIBRE', 'OCUPADA', 'RESERVADA')),
	CONSTRAINT "mesas_unida_sin_estado_propio" CHECK ("mesas"."union_id" is null or "mesas"."estado" = 'LIBRE'),
	CONSTRAINT "mesas_inactiva_suelta" CHECK ("mesas"."activa" or "mesas"."union_id" is null)
);
--> statement-breakpoint
CREATE TABLE "uniones" (
	"id" serial PRIMARY KEY NOT NULL,
	"estado" varchar(20) DEFAULT 'LIBRE' NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uniones_estado_valido" CHECK ("uniones"."estado" in ('LIBRE', 'OCUPADA', 'RESERVADA'))
);
--> statement-breakpoint
ALTER TABLE "mesas" ADD CONSTRAINT "mesas_union_id_uniones_id_fk" FOREIGN KEY ("union_id") REFERENCES "public"."uniones"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "mesas_apodo_unico" ON "mesas" USING btree (lower("apodo"));--> statement-breakpoint
CREATE INDEX "mesas_union_idx" ON "mesas" USING btree ("union_id");