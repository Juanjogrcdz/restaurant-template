CREATE TABLE "reserva_mesas" (
	"reserva_id" uuid NOT NULL,
	"mesa_id" integer NOT NULL,
	CONSTRAINT "reserva_mesas_reserva_id_mesa_id_pk" PRIMARY KEY("reserva_id","mesa_id")
);
--> statement-breakpoint
CREATE TABLE "reservas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nombre_cliente" varchar(100) NOT NULL,
	"telefono_contacto" varchar(25),
	"fecha_hora" timestamp with time zone NOT NULL,
	"personas" smallint NOT NULL,
	"notas" varchar(255),
	"estado" varchar(20) DEFAULT 'PENDIENTE' NOT NULL,
	"creado_por" uuid NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reservas_nombre_no_vacio" CHECK (length(trim("reservas"."nombre_cliente")) > 0),
	CONSTRAINT "reservas_personas_validas" CHECK ("reservas"."personas" between 1 and 200),
	CONSTRAINT "reservas_estado_valido" CHECK ("reservas"."estado" in ('PENDIENTE', 'LLEGO', 'NO_LLEGO', 'CANCELADA'))
);
--> statement-breakpoint
ALTER TABLE "reserva_mesas" ADD CONSTRAINT "reserva_mesas_reserva_id_reservas_id_fk" FOREIGN KEY ("reserva_id") REFERENCES "public"."reservas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reserva_mesas" ADD CONSTRAINT "reserva_mesas_mesa_id_mesas_id_fk" FOREIGN KEY ("mesa_id") REFERENCES "public"."mesas"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reserva_mesas_mesa_idx" ON "reserva_mesas" USING btree ("mesa_id");--> statement-breakpoint
CREATE INDEX "reservas_fecha_hora_idx" ON "reservas" USING btree ("fecha_hora");