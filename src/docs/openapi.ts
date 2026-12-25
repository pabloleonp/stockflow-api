export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'StockFlow API',
    version: '1.0.0',
    description:
      'API REST multi-sucursal para gestión de inventario, movimientos de stock y pedidos con TypeScript, Express, PostgreSQL y Prisma.',
  },
  servers: [{ url: '/api/v1', description: 'API v1' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              code: { type: 'string' },
              message: { type: 'string' },
              details: { type: 'object', nullable: true },
            },
            required: ['code', 'message'],
          },
        },
      },
      AuthResponse: {
        type: 'object',
        properties: {
          user: {
            type: 'object',
            properties: {
              id: { type: 'string', format: 'uuid' },
              email: { type: 'string', format: 'email' },
              name: { type: 'string' },
              role: { type: 'string', enum: ['ADMIN', 'MANAGER', 'STAFF'] },
              branchId: { type: 'string', format: 'uuid', nullable: true },
            },
          },
          accessToken: { type: 'string' },
          refreshToken: { type: 'string' },
        },
      },
      CreateBranch: {
        type: 'object',
        required: ['code', 'name', 'address', 'city'],
        properties: {
          code: { type: 'string', example: 'VLD-01' },
          name: { type: 'string', example: 'Sucursal Valdivia Centro' },
          address: { type: 'string', example: 'Av. Ramón Picarte 420' },
          city: { type: 'string', example: 'Valdivia' },
        },
      },
      CreateProduct: {
        type: 'object',
        required: ['sku', 'name', 'category', 'unitPrice'],
        properties: {
          sku: { type: 'string', example: 'KB-MECH-01' },
          name: { type: 'string', example: 'Teclado Mecánico 75%' },
          description: { type: 'string' },
          category: { type: 'string', example: 'Periféricos' },
          unitPrice: { type: 'integer', example: 64990 },
          minStock: { type: 'integer', example: 5 },
        },
      },
      AdjustStock: {
        type: 'object',
        required: ['branchId', 'productId', 'type', 'quantity'],
        properties: {
          branchId: { type: 'string', format: 'uuid' },
          productId: { type: 'string', format: 'uuid' },
          type: { type: 'string', enum: ['IN', 'OUT', 'ADJUSTMENT'] },
          quantity: { type: 'integer', example: 25 },
          reason: { type: 'string', example: 'Reposición proveedor mensual' },
        },
      },
      TransferStock: {
        type: 'object',
        required: ['fromBranchId', 'toBranchId', 'productId', 'quantity'],
        properties: {
          fromBranchId: { type: 'string', format: 'uuid' },
          toBranchId: { type: 'string', format: 'uuid' },
          productId: { type: 'string', format: 'uuid' },
          quantity: { type: 'integer', example: 10 },
          reason: { type: 'string', example: 'Rebalanceo entre sucursales' },
        },
      },
      CreateOrder: {
        type: 'object',
        required: ['branchId', 'customerName', 'items'],
        properties: {
          branchId: { type: 'string', format: 'uuid' },
          customerName: { type: 'string', example: 'Camila Rojas' },
          customerEmail: { type: 'string', format: 'email', example: 'camila@empresa.cl' },
          notes: { type: 'string' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              required: ['productId', 'quantity'],
              properties: {
                productId: { type: 'string', format: 'uuid' },
                quantity: { type: 'integer', minimum: 1, example: 2 },
              },
            },
          },
        },
      },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Estado del servicio y conexión a PostgreSQL',
        responses: {
          200: { description: 'API operativa' },
          503: { description: 'Base de datos no disponible' },
        },
      },
    },
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Registrar nuevo usuario (rol STAFF por defecto)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password', 'name'],
                properties: {
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string', minLength: 8 },
                  name: { type: 'string' },
                  branchId: { type: 'string', format: 'uuid' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Usuario creado', content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthResponse' } } } },
          409: { description: 'Email ya registrado' },
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Iniciar sesión y obtener access + refresh token',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', format: 'email', example: 'admin@stockflow.cl' },
                  password: { type: 'string', example: 'Admin1234!' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Sesión iniciada', content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthResponse' } } } },
          401: { description: 'Credenciales inválidas' },
        },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotar refresh token y emitir nuevo par de tokens',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['refreshToken'],
                properties: { refreshToken: { type: 'string' } },
              },
            },
          },
        },
        responses: {
          200: { description: 'Tokens renovados' },
          401: { description: 'Refresh token inválido o revocado' },
        },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Revocar refresh token activo',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['refreshToken'],
                properties: { refreshToken: { type: 'string' } },
              },
            },
          },
        },
        responses: { 204: { description: 'Sesión cerrada' } },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Perfil del usuario autenticado',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Perfil actual' } },
      },
    },
    '/branches': {
      get: {
        tags: ['Branches'],
        summary: 'Listar sucursales',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Listado de sucursales' } },
      },
      post: {
        tags: ['Branches'],
        summary: 'Crear sucursal (solo ADMIN)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateBranch' } } },
        },
        responses: { 201: { description: 'Sucursal creada' } },
      },
    },
    '/products': {
      get: {
        tags: ['Products'],
        summary: 'Listar productos con paginación y filtros',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'category', in: 'query', schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Listado paginado de productos' } },
      },
      post: {
        tags: ['Products'],
        summary: 'Crear producto (ADMIN / MANAGER)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateProduct' } } },
        },
        responses: { 201: { description: 'Producto creado' } },
      },
    },
    '/inventory': {
      get: {
        tags: ['Inventory'],
        summary: 'Consultar stock por sucursal y alertas de bajo stock',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'branchId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'productId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'lowStock', in: 'query', schema: { type: 'boolean' } },
        ],
        responses: { 200: { description: 'Inventario actual' } },
      },
    },
    '/inventory/adjust': {
      post: {
        tags: ['Inventory'],
        summary: 'Registrar entrada, salida o ajuste atómico de stock (ADMIN / MANAGER)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/AdjustStock' } } },
        },
        responses: { 200: { description: 'Stock actualizado y movimiento registrado' } },
      },
    },
    '/inventory/transfer': {
      post: {
        tags: ['Inventory'],
        summary: 'Transferir stock entre dos sucursales en transacción atómica (ADMIN / MANAGER)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/TransferStock' } } },
        },
        responses: { 200: { description: 'Transferencia completada' } },
      },
    },
    '/inventory/movements': {
      get: {
        tags: ['Inventory'],
        summary: 'Historial inmutable de movimientos de stock',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Listado de movimientos' } },
      },
    },
    '/orders': {
      get: {
        tags: ['Orders'],
        summary: 'Listar pedidos con paginación y filtro por sucursal/estado',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Listado de pedidos' } },
      },
      post: {
        tags: ['Orders'],
        summary: 'Crear pedido descontando stock atómicamente',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateOrder' } } },
        },
        responses: {
          201: { description: 'Pedido creado y stock reservado' },
          409: { description: 'Stock insuficiente' },
        },
      },
    },
    '/orders/{id}/status': {
      patch: {
        tags: ['Orders'],
        summary: 'Cambiar estado del pedido (restaura stock si pasa a CANCELLED)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: { status: { type: 'string', enum: ['CONFIRMED', 'COMPLETED', 'CANCELLED'] } },
              },
            },
          },
        },
        responses: { 200: { description: 'Estado actualizado' } },
      },
    },
  },
} as const;
