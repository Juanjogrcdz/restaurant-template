CREATE TABLE "categorias" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(80) NOT NULL,
	"orden_visual" integer DEFAULT 0 NOT NULL,
	"activa" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "etiquetas" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(50) NOT NULL,
	"slug" varchar(50) NOT NULL,
	CONSTRAINT "etiquetas_slug_unico" UNIQUE("slug"),
	CONSTRAINT "etiquetas_slug_valido" CHECK ("etiquetas"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE TABLE "plato_etiquetas" (
	"plato_id" uuid NOT NULL,
	"etiqueta_id" integer NOT NULL,
	CONSTRAINT "plato_etiquetas_plato_id_etiqueta_id_pk" PRIMARY KEY("plato_id","etiqueta_id")
);
--> statement-breakpoint
CREATE TABLE "platos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"categoria_id" integer NOT NULL,
	"nombre" varchar(120) NOT NULL,
	"descripcion" text,
	"precio_actual" numeric(10, 2) NOT NULL,
	"imagen_url" text,
	"disponible" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platos_precio_positivo" CHECK ("platos"."precio_actual" > 0)
);
--> statement-breakpoint
CREATE TABLE "detalle_pedidos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pedido_id" uuid NOT NULL,
	"plato_id" uuid NOT NULL,
	"nombre_plato_historico" varchar(120) NOT NULL,
	"precio_unitario_historico" numeric(10, 2) NOT NULL,
	"cantidad" integer NOT NULL,
	"notas_plato" varchar(255),
	CONSTRAINT "detalle_cantidad_positiva" CHECK ("detalle_pedidos"."cantidad" > 0),
	CONSTRAINT "detalle_precio_positivo" CHECK ("detalle_pedidos"."precio_unitario_historico" > 0)
);
--> statement-breakpoint
CREATE TABLE "pedidos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"codigo_corto" varchar(15) NOT NULL,
	"cliente_id" uuid,
	"nombre_cliente_temporal" varchar(100) NOT NULL,
	"telefono_contacto" varchar(25) NOT NULL,
	"tipo_entrega" varchar(20) NOT NULL,
	"direccion_entrega" text,
	"notas_generales" text,
	"total_calculado" numeric(10, 2) NOT NULL,
	"estado" varchar(20) DEFAULT 'PENDIENTE_PAGO' NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pedidos_codigo_corto_unico" UNIQUE("codigo_corto"),
	CONSTRAINT "pedidos_codigo_formato" CHECK ("pedidos"."codigo_corto" ~ '^PED-[A-HJKMNP-Z2-9]{5}$'),
	CONSTRAINT "pedidos_tipo_entrega_valido" CHECK ("pedidos"."tipo_entrega" in ('RECOGER', 'DOMICILIO')),
	CONSTRAINT "pedidos_estado_valido" CHECK ("pedidos"."estado" in ('PENDIENTE_PAGO', 'EN_PROCESO', 'PAGADO', 'ENTREGADO', 'CANCELADO')),
	CONSTRAINT "pedidos_total_positivo" CHECK ("pedidos"."total_calculado" > 0),
	CONSTRAINT "pedidos_domicilio_requiere_direccion" CHECK ("pedidos"."tipo_entrega" <> 'DOMICILIO' or coalesce(length(trim("pedidos"."direccion_entrega")), 0) > 0)
);
--> statement-breakpoint
CREATE TABLE "configuracion_restaurante" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre_comercial" varchar(120) NOT NULL,
	"eslogan" varchar(255),
	"telefono_whatsapp" varchar(25) NOT NULL,
	"direccion_texto" varchar(255) NOT NULL,
	"url_google_maps" text,
	"color_primario_hex" varchar(7) DEFAULT '#EA580C' NOT NULL,
	"color_acento_hex" varchar(7) DEFAULT '#1E293B' NOT NULL,
	"moneda_codigo" varchar(5) DEFAULT 'COP' NOT NULL,
	"zona_horaria" varchar(50) DEFAULT 'America/Bogota' NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "configuracion_fila_unica" CHECK ("configuracion_restaurante"."id" = 1),
	CONSTRAINT "configuracion_telefono_valido" CHECK ("configuracion_restaurante"."telefono_whatsapp" ~ '^[0-9]{8,15}$'),
	CONSTRAINT "configuracion_color_primario_valido" CHECK ("configuracion_restaurante"."color_primario_hex" ~ '^#[0-9A-Fa-f]{6}$'),
	CONSTRAINT "configuracion_color_acento_valido" CHECK ("configuracion_restaurante"."color_acento_hex" ~ '^#[0-9A-Fa-f]{6}$'),
	CONSTRAINT "configuracion_moneda_valida" CHECK ("configuracion_restaurante"."moneda_codigo" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE TABLE "horarios" (
	"id" serial PRIMARY KEY NOT NULL,
	"dia_semana" smallint NOT NULL,
	"hora_apertura" varchar(5) NOT NULL,
	"hora_cierre" varchar(5) NOT NULL,
	"cerrado" boolean DEFAULT false NOT NULL,
	CONSTRAINT "horarios_dia_semana_unico" UNIQUE("dia_semana"),
	CONSTRAINT "horarios_dia_valido" CHECK ("horarios"."dia_semana" between 0 and 6),
	CONSTRAINT "horarios_apertura_valida" CHECK ("horarios"."hora_apertura" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
	CONSTRAINT "horarios_cierre_valido" CHECK ("horarios"."hora_cierre" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
);
--> statement-breakpoint
CREATE TABLE "usuarios_admin" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(150) NOT NULL,
	"password_hash" text NOT NULL,
	"rol" varchar(20) DEFAULT 'ADMIN' NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usuarios_admin_rol_valido" CHECK ("usuarios_admin"."rol" in ('ADMIN', 'OPERADOR'))
);
--> statement-breakpoint
ALTER TABLE "plato_etiquetas" ADD CONSTRAINT "plato_etiquetas_plato_id_platos_id_fk" FOREIGN KEY ("plato_id") REFERENCES "public"."platos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plato_etiquetas" ADD CONSTRAINT "plato_etiquetas_etiqueta_id_etiquetas_id_fk" FOREIGN KEY ("etiqueta_id") REFERENCES "public"."etiquetas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platos" ADD CONSTRAINT "platos_categoria_id_categorias_id_fk" FOREIGN KEY ("categoria_id") REFERENCES "public"."categorias"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "detalle_pedidos" ADD CONSTRAINT "detalle_pedidos_pedido_id_pedidos_id_fk" FOREIGN KEY ("pedido_id") REFERENCES "public"."pedidos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "plato_etiquetas_etiqueta_idx" ON "plato_etiquetas" USING btree ("etiqueta_id");--> statement-breakpoint
CREATE INDEX "platos_categoria_idx" ON "platos" USING btree ("categoria_id");--> statement-breakpoint
CREATE INDEX "detalle_pedidos_pedido_idx" ON "detalle_pedidos" USING btree ("pedido_id");--> statement-breakpoint
CREATE INDEX "pedidos_estado_creado_idx" ON "pedidos" USING btree ("estado","creado_en" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "usuarios_admin_email_unico" ON "usuarios_admin" USING btree (lower("email"));