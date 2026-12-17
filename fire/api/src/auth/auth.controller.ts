import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  ApiBearerAuth,
  ApiOAuth2,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthUser } from './auth-user.js';

@ApiTags('auth')
@ApiBearerAuth()
@ApiOAuth2([])
@Controller('auth')
export class AuthController {
  @Get('me')
  @Can.Anyone()
  @ApiOkResponse({ description: 'The caller, as read from the access token.' })
  me(@CurrentUser() user: AuthUser): AuthUser {
    return user;
  }
}
