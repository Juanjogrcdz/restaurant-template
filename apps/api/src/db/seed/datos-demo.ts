/**
 * DATOS DEMO — restaurante ficticio para desarrollo y demostración.
 *
 * Principio white-label: para adaptar la plantilla a un cliente real, este es
 * el ÚNICO archivo que cambia (más el tema visual desde el panel). La lógica
 * del seed (seed.ts) no sabe nada de este restaurante en particular.
 *
 * Los datos de contacto son FICTICIOS.
 */

export interface DatosDemo {
  configuracion: {
    nombreComercial: string;
    eslogan: string;
    telefonoWhatsapp: string;
    direccionTexto: string;
    urlGoogleMaps: string;
    colorPrimarioHex: string;
    colorAcentoHex: string;
    monedaCodigo: string;
    zonaHoraria: string;
    formatoRegional: string;
  };
  /** Un registro por día. diaSemana: 0 = domingo ... 6 = sábado. */
  horarios: {
    diaSemana: number;
    horaApertura: string;
    horaCierre: string;
    cerrado: boolean;
  }[];
  categorias: { nombre: string; ordenVisual: number; activa: boolean }[];
  /** Salón de la App v1: apodo y capacidad, en el orden del salón. */
  mesas: { apodo: string; capacidad: number }[];
  etiquetas: { nombre: string; slug: string }[];
  platos: {
    categoria: string;
    nombre: string;
    descripcion: string;
    /** Precio en la moneda configurada, como texto decimal exacto (NUMERIC). */
    precio: string;
    disponible: boolean;
    etiquetas: string[];
  }[];
}

export const datosDemo = {
  configuracion: {
    nombreComercial: 'La Brasa Dorada',
    eslogan: 'Cocina colombiana a la leña, como en casa',
    telefonoWhatsapp: '573001234567',
    direccionTexto: 'Calle 00 # 00-00, Bogotá (dirección ficticia)',
    urlGoogleMaps: 'https://www.google.com/maps/search/?api=1&query=Bogota+Colombia',
    colorPrimarioHex: '#EA580C',
    colorAcentoHex: '#1E293B',
    monedaCodigo: 'COP',
    zonaHoraria: 'America/Bogota',
    formatoRegional: 'es-CO',
  },

  horarios: [
    { diaSemana: 0, horaApertura: '12:00', horaCierre: '17:00', cerrado: false }, // domingo: solo almuerzo
    { diaSemana: 1, horaApertura: '00:00', horaCierre: '00:00', cerrado: true }, // lunes: descanso
    { diaSemana: 2, horaApertura: '11:30', horaCierre: '22:00', cerrado: false },
    { diaSemana: 3, horaApertura: '11:30', horaCierre: '22:00', cerrado: false },
    { diaSemana: 4, horaApertura: '11:30', horaCierre: '22:00', cerrado: false },
    // Viernes y sábado cruzan la medianoche: cierran a las 02:00 del día siguiente
    { diaSemana: 5, horaApertura: '11:30', horaCierre: '02:00', cerrado: false },
    { diaSemana: 6, horaApertura: '11:30', horaCierre: '02:00', cerrado: false },
  ],

  categorias: [
    { nombre: 'Entradas', ordenVisual: 1, activa: true },
    { nombre: 'Platos fuertes', ordenVisual: 2, activa: true },
    { nombre: 'Bebidas', ordenVisual: 3, activa: true },
    { nombre: 'Postres', ordenVisual: 4, activa: true },
  ],

  etiquetas: [
    { nombre: 'Recomendado', slug: 'recomendado' },
    { nombre: 'Vegetariano', slug: 'vegetariano' },
    { nombre: 'Sin gluten', slug: 'sin-gluten' },
    { nombre: 'Picante', slug: 'picante' },
    { nombre: 'Para compartir', slug: 'para-compartir' },
  ],

  platos: [
    // --- Entradas
    {
      categoria: 'Entradas',
      nombre: 'Empanadas de pipián',
      descripcion: 'Tres empanadas crocantes rellenas de papa y maní, con ají casero.',
      precio: '9000',
      disponible: true,
      etiquetas: ['vegetariano', 'recomendado'],
    },
    {
      categoria: 'Entradas',
      nombre: 'Patacones con hogao',
      descripcion: 'Plátano verde frito con hogao de tomate y cebolla.',
      precio: '12000',
      disponible: true,
      etiquetas: ['vegetariano', 'sin-gluten', 'para-compartir'],
    },
    {
      categoria: 'Entradas',
      nombre: 'Chicharrón con arepa',
      descripcion: 'Chicharrón carnudo con arepa de maíz y limón.',
      precio: '15000',
      disponible: true,
      etiquetas: ['sin-gluten', 'para-compartir'],
    },
    // --- Platos fuertes
    {
      categoria: 'Platos fuertes',
      nombre: 'Bandeja paisa',
      descripcion: 'Frijoles, arroz, carne molida, chicharrón, chorizo, huevo, aguacate y arepa.',
      precio: '32000',
      disponible: true,
      etiquetas: ['recomendado'],
    },
    {
      categoria: 'Platos fuertes',
      nombre: 'Ajiaco santafereño',
      descripcion: 'Sopa de tres papas con pollo, mazorca y guascas. Con crema y alcaparras.',
      precio: '26000',
      disponible: true,
      etiquetas: ['sin-gluten', 'recomendado'],
    },
    {
      categoria: 'Platos fuertes',
      nombre: 'Sobrebarriga en salsa criolla',
      descripcion: 'Sobrebarriga cocinada a fuego lento, con papa salada y arroz.',
      precio: '29000',
      disponible: true,
      etiquetas: [],
    },
    {
      categoria: 'Platos fuertes',
      nombre: 'Pechuga al ají',
      descripcion: 'Pechuga a la brasa bañada en salsa de ají amarillo, con papas rústicas.',
      precio: '27000',
      disponible: true,
      etiquetas: ['picante', 'sin-gluten'],
    },
    {
      categoria: 'Platos fuertes',
      nombre: 'Bowl de quinua y vegetales',
      descripcion: 'Quinua, vegetales asados, aguacate y vinagreta de maracuyá.',
      precio: '24000',
      disponible: true,
      etiquetas: ['vegetariano', 'sin-gluten'],
    },
    {
      categoria: 'Platos fuertes',
      nombre: 'Cazuela de mariscos',
      descripcion: 'Mariscos en salsa de coco, con arroz blanco y patacón.',
      precio: '38000',
      // Agotado a propósito: permite probar la insignia "Agotado" y el rechazo del pedido
      disponible: false,
      etiquetas: ['picante'],
    },
    // --- Bebidas
    {
      categoria: 'Bebidas',
      nombre: 'Limonada de coco',
      descripcion: 'Limonada cremosa con leche de coco.',
      precio: '9000',
      disponible: true,
      etiquetas: ['vegetariano', 'sin-gluten'],
    },
    {
      categoria: 'Bebidas',
      nombre: 'Jugo de lulo',
      descripcion: 'Jugo natural en agua o en leche.',
      precio: '7000',
      disponible: true,
      etiquetas: ['vegetariano', 'sin-gluten'],
    },
    // --- Postres
    {
      categoria: 'Postres',
      nombre: 'Torta tres leches',
      descripcion: 'Bizcocho húmedo bañado en tres leches con canela.',
      precio: '10000',
      disponible: true,
      etiquetas: ['vegetariano', 'recomendado'],
    },
    {
      categoria: 'Postres',
      nombre: 'Obleas con arequipe',
      descripcion: 'Obleas crujientes con arequipe, queso y mora.',
      precio: '8000',
      disponible: true,
      etiquetas: ['vegetariano'],
    },
  ],
  mesas: [
    { apodo: 'M1', capacidad: 2 },
    { apodo: 'M2', capacidad: 4 },
    { apodo: 'M3', capacidad: 4 },
    { apodo: 'M4', capacidad: 2 },
    { apodo: 'M5', capacidad: 6 },
    { apodo: 'Barra', capacidad: 1 },
    { apodo: 'Terraza 1', capacidad: 4 },
    { apodo: 'Terraza 2', capacidad: 2 },
  ],
} satisfies DatosDemo;
