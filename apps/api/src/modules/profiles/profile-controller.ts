import {
  Body, Controller, Delete, Get, Header, HttpCode, HttpStatus, Param,
  Patch, Post, Req, Res, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  avatarMaxBytes, deleteAccountSchema, preferencesPatchSchema, profilePatchSchema, userIdSchema,
  type DeleteAccount, type PreferencesPatch, type ProfilePatch,
} from '@univy/shared';
import { ApiException } from '../../common/http/api-exception-filter';
import type { AuthenticatedUser } from '../auth/access-policy';
import { ProfileService } from './profile-service';
import { cleanAvatar } from './clean-avatar';

type AccountRequest = { user: AuthenticatedUser };
type AvatarFile = { buffer: Buffer };

@ApiBearerAuth()
@Controller()
export class ProfileController {
  constructor(private readonly profiles: ProfileService) {}

  @Get('me')
  @Header('Cache-Control', 'no-store')
  me(@Req() request: AccountRequest) {
    return this.profiles.me(request.user.id);
  }

  @Patch('me')
  @Header('Cache-Control', 'no-store')
  updateProfile(@Req() request: AccountRequest, @Body({ schema: profilePatchSchema }) patch: ProfilePatch) {
    return this.profiles.updateProfile(request.user.id, patch);
  }

  @Get('users/:id')
  @Header('Cache-Control', 'no-store')
  user(@Req() request: AccountRequest, @Param('id', { schema: userIdSchema }) id: string) {
    return this.profiles.user(request.user.id, id);
  }

  @Get('me/preferences')
  @Header('Cache-Control', 'no-store')
  async preferences(
    @Req() request: AccountRequest,
    @Res({ passthrough: true }) response: { setHeader(name: string, value: string): void },
  ) {
    const { preferences, saved } = await this.profiles.getPreferences(request.user.id);
    response.setHeader('X-Univy-Preferences-Saved', String(saved));
    return preferences;
  }

  @Patch('me/preferences')
  updatePreferences(@Req() request: AccountRequest, @Body({ schema: preferencesPatchSchema }) patch: PreferencesPatch) {
    return this.profiles.updatePreferences(request.user.id, patch);
  }

  @Post('uploads/avatar')
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' } } } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: avatarMaxBytes + 1, files: 1, fields: 0 } }))
  async uploadAvatar(@Req() request: AccountRequest, @UploadedFile() file?: AvatarFile) {
    if (!file?.buffer.length) throw new ApiException(
      { code: 'AVATAR_REQUIRED', message: 'Choose an avatar image' }, HttpStatus.BAD_REQUEST,
    );
    if (file.buffer.length > avatarMaxBytes) throw new ApiException(
      { code: 'PAYLOAD_TOO_LARGE', message: 'The avatar is too large' }, HttpStatus.PAYLOAD_TOO_LARGE,
    );
    const cleaned = await cleanAvatar(file.buffer);
    if (!cleaned) throw new ApiException(
      { code: 'INVALID_AVATAR_TYPE', message: 'Choose a valid JPEG, PNG, or WebP image' }, HttpStatus.UNSUPPORTED_MEDIA_TYPE,
    );
    return this.profiles.uploadAvatar(request.user.id, cleaned);
  }

  @Delete('me')
  @HttpCode(204)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async deleteAccount(@Req() request: AccountRequest, @Body({ schema: deleteAccountSchema }) confirmation: DeleteAccount) {
    await this.profiles.deleteAccount(request.user.id, confirmation.password);
  }
}
