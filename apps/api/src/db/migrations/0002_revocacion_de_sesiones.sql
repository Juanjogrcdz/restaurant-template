ALTER TABLE "usuarios_admin" ADD COLUMN "activo" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "usuarios_admin" ADD COLUMN "version_sesion" integer DEFAULT 0 NOT NULL;