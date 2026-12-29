// @ts-check
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * FRONTERAS DE ARQUITECTURA (ESPECIFICACION.md §2.2)
 *
 * Un módulo NO puede importar:
 *   - el esquema de tablas de otro módulo (db/schema/<otro>),
 *   - el índice con todas las tablas (db/schema o db/schema/index),
 *   - nada de otro módulo, EXCEPTO su carpeta pública `contracts/`.
 *
 * Así la regla "cada módulo es dueño de sus tablas" deja de depender de la
 * disciplina de cada desarrollador: si alguien la rompe, el lint falla en CI.
 * A esto se le llama "fitness function" de arquitectura.
 */
const MODULOS = ['restaurante', 'catalogo', 'pedidos', 'seguridad', 'mesas'];

const reglasDeFrontera = MODULOS.map((modulo) => {
  const otros = MODULOS.filter((m) => m !== modulo).join('|');
  return {
    files: [`apps/api/src/modules/${modulo}/**/*.ts`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '(^|/)db/schema(/index)?$',
              message: `El módulo "${modulo}" debe importar solo su propio esquema (db/schema/${modulo}).`,
            },
            {
              regex: `(^|/)db/schema/(${otros})$`,
              message: `"${modulo}" no puede leer tablas de otro módulo. Usa el contrato público del módulo dueño.`,
            },
            {
              regex: `(^|/)(${otros})/(?!contracts(/|$))`,
              message: `"${modulo}" solo puede importar la carpeta contracts/ de otro módulo.`,
            },
          ],
        },
      ],
    },
  };
});

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/node_modules/**',
      'apps/api/src/db/migrations/**',
    ],
  },

  js.configs.recommended,

  // Reglas de TypeScript que usan la información de tipos (más potentes:
  // por ejemplo detectan promesas que nadie espera con await)
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          // Archivos sueltos de la raíz que no pertenecen a ningún tsconfig
          allowDefaultProject: ['vitest.config.ts'],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },

  // Archivos de configuración en JavaScript: sin reglas que requieren tipos
  {
    files: ['**/*.{js,mjs,cjs}'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },

  // Backend
  {
    files: ['apps/api/**/*.ts'],
    languageOptions: { globals: globals.node },
  },

  // Frontend: reglas de los hooks de React
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
    languageOptions: { globals: globals.browser },
  },

  // Reglas del proyecto
  {
    rules: {
      // Variables sin usar: error, salvo las que empiezan con _ (ej. _request)
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      // Importar tipos con `import type` (coherente con verbatimModuleSyntax)
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },

  ...reglasDeFrontera,

  // Siempre al final: desactiva las reglas de estilo que se pelean con Prettier
  prettier,
);
