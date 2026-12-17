import {
  Body,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  type Type,
} from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOAuth2,
  ApiOkResponse,
  ApiOperation,
  ApiPreconditionFailedResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import { RolePolicy } from '../../auth/role.policy.js';
import type { EntityId } from '../database/base.entity.js';
import type { BaseCrudService, ResourceResponse } from './base-crud.service.js';
import {
  pageResponseSchema,
  type ListQuery,
  type Page,
} from './crud.schemas.js';
import { parseIfMatch, toEtag } from './etag.js';

export type CrudOperation = 'list' | 'read' | 'create' | 'update' | 'delete';

export interface CrudControllerOptions<
  TId extends EntityId,
  TCreate,
  TUpdate,
  TResponse extends ResourceResponse<TId>,
  TQuery extends ListQuery,
> {
  /** Singular name for docs: "rule". */
  name: string;
  idSchema: z.ZodType<TId, unknown>;
  createSchema: z.ZodType<TCreate, unknown>;
  updateSchema: z.ZodType<TUpdate, unknown>;
  responseSchema: z.ZodType<TResponse, unknown>;
  listQuerySchema: z.ZodType<TQuery, unknown>;
  /**
   * Keycloak roles allowed per operation (any of them). An operation left
   * out, or given `[]`, is open to every signed-in user.
   */
  roles?: Partial<Record<CrudOperation, readonly string[]>>;
}

/** The service a CRUD controller calls; the entity type doesn't matter to HTTP. */
export type CrudService<
  TId extends EntityId,
  TCreate,
  TUpdate,
  TResponse extends ResourceResponse<TId>,
  TQuery extends ListQuery,
> = Pick<
  BaseCrudService<never, TCreate, TUpdate, TResponse, TQuery, TId>,
  'list' | 'findOne' | 'create' | 'update' | 'remove'
>;

export interface CrudControllerHost<
  TId extends EntityId,
  TCreate,
  TUpdate,
  TResponse extends ResourceResponse<TId>,
  TQuery extends ListQuery,
> {
  readonly service: CrudService<TId, TCreate, TUpdate, TResponse, TQuery>;
  list(query: TQuery): Promise<Page<TResponse>>;
  findOne(id: TId, res: Response): Promise<TResponse>;
  create(body: TCreate, req: Request, res: Response): Promise<TResponse>;
  update(
    id: TId,
    body: TUpdate,
    ifMatch: string | undefined,
    res: Response,
  ): Promise<TResponse>;
  remove(id: TId, ifMatch: string | undefined): Promise<void>;
}

/**
 * Builds a base class with the RESTful CRUD routes of one resource:
 *
 * | Route | Success | Errors |
 * |---|---|---|
 * | `GET /` (`?page&limit&sort` + filters) | 200 page | 400 |
 * | `GET /:id` | 200 + `ETag` | 404 |
 * | `POST /` | 201 + `Location` + `ETag` | 400, 409 |
 * | `PATCH /:id` (optional `If-Match`) | 200 + `ETag` | 400, 404, 409, 412 |
 * | `DELETE /:id` (optional `If-Match`) | 204 | 404, 409, 412 |
 *
 * Every route also answers 401 without a valid token and 403 without the
 * required role. Use it with the resource's path and service:
 *
 * ```ts
 * @ApiTags('rules')
 * @Controller('rules')
 * export class RulesController extends CrudController(ruleCrudOptions) {
 *   constructor(service: RulesService) {
 *     super(service);
 *   }
 * }
 * ```
 *
 * Add routes for non-CRUD actions in the subclass (e.g. `POST /rules/:id/apply`).
 */
export function CrudController<
  TId extends EntityId,
  TCreate,
  TUpdate,
  TResponse extends ResourceResponse<TId>,
  TQuery extends ListQuery,
>(
  options: CrudControllerOptions<TId, TCreate, TUpdate, TResponse, TQuery>,
): Type<CrudControllerHost<TId, TCreate, TUpdate, TResponse, TQuery>> {
  const {
    name,
    idSchema,
    createSchema,
    updateSchema,
    responseSchema,
    listQuerySchema,
  } = options;
  const roles = (operation: CrudOperation) => options.roles?.[operation] ?? [];
  const ifMatchHeader = ApiHeader({
    name: 'If-Match',
    required: false,
    description:
      'ETag from a previous read; the request fails with 412 if the resource changed since.',
  });

  @ApiBearerAuth()
  @ApiOAuth2([])
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token.' })
  @ApiForbiddenResponse({ description: 'The caller lacks the required role.' })
  class CrudControllerBase implements CrudControllerHost<
    TId,
    TCreate,
    TUpdate,
    TResponse,
    TQuery
  > {
    constructor(
      readonly service: CrudService<TId, TCreate, TUpdate, TResponse, TQuery>,
    ) {}

    @Get()
    @Can(RolePolicy, 'hasAnyRole', () => [roles('list')])
    @ApiOperation({ summary: `List ${name} resources` })
    @ApiOkResponse({ standardSchema: pageResponseSchema(responseSchema) })
    @ApiBadRequestResponse({
      description: 'Invalid paging, sorting or filter parameters.',
    })
    list(
      @Query({ schema: listQuerySchema }) query: TQuery,
    ): Promise<Page<TResponse>> {
      return this.service.list(query);
    }

    @Get(':id')
    @Can(RolePolicy, 'hasAnyRole', () => [roles('read')])
    @ApiOperation({ summary: `Get one ${name}` })
    @ApiOkResponse({ standardSchema: responseSchema })
    @ApiNotFoundResponse()
    async findOne(
      @Param('id', { schema: idSchema }) id: TId,
      @Res({ passthrough: true }) res: Response,
    ): Promise<TResponse> {
      const resource = await this.service.findOne(id);
      res.setHeader('ETag', toEtag(resource.version));
      return resource;
    }

    @Post()
    @Can(RolePolicy, 'hasAnyRole', () => [roles('create')])
    @ApiOperation({ summary: `Create a ${name}` })
    @ApiCreatedResponse({ standardSchema: responseSchema })
    @ApiBadRequestResponse()
    @ApiConflictResponse()
    async create(
      @Body({ schema: createSchema }) body: TCreate,
      @Req() req: Request,
      @Res({ passthrough: true }) res: Response,
    ): Promise<TResponse> {
      const resource = await this.service.create(body);
      const collection = req.originalUrl.split('?')[0].replace(/\/+$/, '');
      res.location(`${collection}/${encodeURIComponent(String(resource.id))}`);
      res.setHeader('ETag', toEtag(resource.version));
      return resource;
    }

    @Patch(':id')
    @Can(RolePolicy, 'hasAnyRole', () => [roles('update')])
    @ApiOperation({ summary: `Update part of a ${name}` })
    @ifMatchHeader
    @ApiOkResponse({ standardSchema: responseSchema })
    @ApiBadRequestResponse()
    @ApiNotFoundResponse()
    @ApiConflictResponse()
    @ApiPreconditionFailedResponse()
    async update(
      @Param('id', { schema: idSchema }) id: TId,
      @Body({ schema: updateSchema }) body: TUpdate,
      @Headers('if-match') ifMatch: string | undefined,
      @Res({ passthrough: true }) res: Response,
    ): Promise<TResponse> {
      const resource = await this.service.update(
        id,
        body,
        parseIfMatch(ifMatch),
      );
      res.setHeader('ETag', toEtag(resource.version));
      return resource;
    }

    @Delete(':id')
    @HttpCode(204)
    @Can(RolePolicy, 'hasAnyRole', () => [roles('delete')])
    @ApiOperation({ summary: `Delete a ${name}` })
    @ifMatchHeader
    @ApiNoContentResponse()
    @ApiNotFoundResponse()
    @ApiConflictResponse()
    @ApiPreconditionFailedResponse()
    remove(
      @Param('id', { schema: idSchema }) id: TId,
      @Headers('if-match') ifMatch: string | undefined,
    ): Promise<void> {
      return this.service.remove(id, parseIfMatch(ifMatch));
    }
  }

  return CrudControllerBase;
}
