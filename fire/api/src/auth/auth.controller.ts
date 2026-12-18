import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  ApiBearerAuth,
  ApiOAuth2,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { z } from 'zod';
import { ApiProblemResponses } from '../common/http/api-problem-responses.decorator.js';
import type { AuthUser } from './auth-user.js';

export const authUserSchema = z
  .object({
    id: z.string().meta({ description: 'Keycloak user id (`sub`)' }),
    username: z.string(),
    email: z.string().nullable(),
    name: z.string().nullable(),
    roles: z.array(z.string()),
  })
  .meta({ id: 'AuthUser' });

@ApiTags('auth')
@ApiBearerAuth()
@ApiOAuth2([])
@Controller('auth')
export class AuthController {
  @Get('me')
  @Can.Anyone()
  @ApiOperation({
    summary: 'The caller, as read from the access token',
    operationId: 'getCurrentUser',
  })
  @ApiOkResponse({ standardSchema: authUserSchema })
  @ApiProblemResponses(401, 500)
  me(@CurrentUser() user: AuthUser): AuthUser {
    return user;
  }
}
