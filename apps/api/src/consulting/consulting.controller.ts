import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { PermissionsGuard, TenantGuard } from '../common/guards';
import { CurrentUser, RequirePermissions, RequireProduct, Tenant } from '../common/decorators';
import { AuthUser, RequestWithUser, TenantContext, requestMeta } from '../common/types';
import { CONFIGURABLE_PRODUCTS } from '../common/products';
import { MAX_FILE_BYTES, UploadedFile as Upload } from '../real-estate/storage';
import { sendBytes } from '../tech/tech.controller';
import { Cell, toCsv, toXlsx, XLSX_TYPE } from '../common/xlsx';
import { ConsultingService } from './consulting.service';
import { ConsultingClientsService } from './consulting-clients.service';
import { ConsultingRecordsService } from './consulting-records.service';
import { ConsultingMeetingsService } from './consulting-meetings.service';
import { ConsultingDocumentsService } from './consulting-documents.service';
import { ConsultingProjectsService } from './consulting-projects.service';
import {
  ClientDto,
  ClientQuery,
  CreateClientDto,
  CreateMeetingDto,
  CreateProjectDto,
  CreateRecordDto,
  CreateTaskDto,
  DocumentQuery,
  DownloadQuery,
  MeetingDto,
  MeetingQuery,
  NewVersionDto,
  NoteDto,
  ProjectDto,
  ProjectQuery,
  ExportQuery, RangeQuery, RecordExportQuery,
  RecordDto,
  RecordQuery,
  TaskDto,
  TaskQuery,
  UpdateDocumentDto,
  UploadDocumentDto,
  WorkspaceSettingsDto,
} from './consulting.dto';

const ID = new ParseUUIDPipe();
const MODULE_KEY = /^[a-z0-9][a-z0-9-]{0,59}$/;

/**
 * Consulting OS. Every route: a signed-in member of a business whose industry
 * is in the Consulting category (product gate), with at least workspace
 * access; each service then checks the operation is in the user's published
 * workspace and the finer permission.
 */
/** Sends a table as a CSV (default) or Excel download. */
function sendTable(res: Response, file: string, sheet: string, rows: Cell[][], format?: 'csv' | 'xlsx') {
  const safe = file.replace(/[^a-z0-9.-]+/gi, '-');
  if (format === 'xlsx') {
    res.set({ 'Content-Type': XLSX_TYPE, 'Content-Disposition': `attachment; filename="${safe}.xlsx"`, 'Cache-Control': 'no-store' });
    res.send(toXlsx([{ name: sheet, rows }]));
    return;
  }
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${safe}.csv"`, 'Cache-Control': 'no-store' });
  res.send('\ufeff' + toCsv(rows));
}

@ApiTags('consulting')
@ApiBearerAuth()
@Controller('consulting')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(...CONFIGURABLE_PRODUCTS)
@RequirePermissions('consult.dashboard.view')
export class ConsultingController {
  constructor(private readonly svc: ConsultingService) {}

  @Get('workspace')
  workspace(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.svc.workspace(t, u);
  }

  @Get('lookups')
  lookups(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.svc.lookups(t, u);
  }

  @Get('dashboard')
  dashboard(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.svc.dashboard(t, u);
  }

  @Get('calendar')
  calendar(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: RangeQuery) {
    return this.svc.calendar(t, u, q);
  }

  @Get('reports')
  reports(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: RangeQuery) {
    return this.svc.reports(t, u, q);
  }

  @Get('reports/export')
  async exportReports(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ExportQuery, @Req() req: RequestWithUser, @Res() res: Response) {
    const { rows } = await this.svc.reportRows(t, u, q, requestMeta(req));
    sendTable(res, `report-${q.from}-to-${q.to}`, 'Report', rows, q.format);
  }

  @Get('settings')
  settings(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.svc.settings(t, u);
  }

  @Put('settings')
  updateSettings(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: WorkspaceSettingsDto, @Req() req: RequestWithUser) {
    return this.svc.updateSettings(t, u, dto, requestMeta(req));
  }
}

@ApiTags('consulting')
@ApiBearerAuth()
@Controller('consulting/clients')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(...CONFIGURABLE_PRODUCTS)
@RequirePermissions('consult.dashboard.view')
export class ConsultingClientsController {
  constructor(private readonly svc: ConsultingClientsService) {}

  @Get()
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ClientQuery) {
    return this.svc.list(t, u, q);
  }

  @Get(':id')
  get(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.svc.get(t, u, id);
  }

  @Post()
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateClientDto) {
    return this.svc.create(t, u, dto);
  }

  @Patch(':id')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ClientDto) {
    return this.svc.update(t, u, id, dto);
  }

  @Delete(':id')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.svc.remove(t, u, id, requestMeta(req));
  }
}

@ApiTags('consulting')
@ApiBearerAuth()
@Controller('consulting')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(...CONFIGURABLE_PRODUCTS)
@RequirePermissions('consult.dashboard.view')
export class ConsultingRecordsController {
  constructor(private readonly svc: ConsultingRecordsService) {}

  private key(key: string) {
    if (!MODULE_KEY.test(key)) throw new NotFoundException('Unknown operation');
    return key;
  }

  @Get('ops/:key/records/export')
  async exportRecords(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('key') key: string, @Query() q: RecordExportQuery, @Req() req: RequestWithUser, @Res() res: Response) {
    const { name, rows } = await this.svc.exportRows(t, u, this.key(key), q, requestMeta(req));
    sendTable(res, `${key}-${new Date().toISOString().slice(0, 10)}`, name, rows, q.format);
  }

  @Get('ops/:key/records')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('key') key: string, @Query() q: RecordQuery) {
    return this.svc.list(t, u, this.key(key), q);
  }

  @Post('ops/:key/records')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('key') key: string, @Body() dto: CreateRecordDto) {
    return this.svc.create(t, u, this.key(key), dto);
  }

  @Get('records/:id')
  get(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.svc.get(t, u, id);
  }

  @Patch('records/:id')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: RecordDto) {
    return this.svc.update(t, u, id, dto);
  }

  @Delete('records/:id')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.svc.remove(t, u, id, requestMeta(req));
  }

  @Post('records/:id/notes')
  addNote(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: NoteDto) {
    return this.svc.addNote(t, u, id, dto);
  }
}

@ApiTags('consulting')
@ApiBearerAuth()
@Controller('consulting/meetings')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(...CONFIGURABLE_PRODUCTS)
@RequirePermissions('consult.dashboard.view')
export class ConsultingMeetingsController {
  constructor(private readonly svc: ConsultingMeetingsService) {}

  @Get()
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: MeetingQuery) {
    return this.svc.list(t, u, q);
  }

  @Post()
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateMeetingDto) {
    return this.svc.create(t, u, dto);
  }

  @Patch(':id')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: MeetingDto) {
    return this.svc.update(t, u, id, dto);
  }

  @Delete(':id')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.svc.remove(t, u, id);
  }
}

const UPLOAD = FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1 } });

@ApiTags('consulting')
@ApiBearerAuth()
@Controller('consulting/documents')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(...CONFIGURABLE_PRODUCTS)
@RequirePermissions('consult.dashboard.view')
export class ConsultingDocumentsController {
  constructor(private readonly svc: ConsultingDocumentsService) {}

  @Get()
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: DocumentQuery) {
    return this.svc.list(t, u, q);
  }

  @Post()
  @UseInterceptors(UPLOAD)
  upload(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @UploadedFile() file: Upload | undefined, @Body() dto: UploadDocumentDto, @Req() req: RequestWithUser) {
    return this.svc.upload(t, u, file, dto, requestMeta(req));
  }

  @Patch(':id')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: UpdateDocumentDto, @Req() req: RequestWithUser) {
    return this.svc.update(t, u, id, dto, requestMeta(req));
  }

  @Get(':id/versions')
  versions(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.svc.versions(t, u, id);
  }

  @Post(':id/versions')
  @UseInterceptors(UPLOAD)
  newVersion(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @UploadedFile() file: Upload | undefined, @Body() dto: NewVersionDto, @Req() req: RequestWithUser) {
    return this.svc.newVersion(t, u, id, file, dto, requestMeta(req));
  }

  /** Authenticated download (the web app fetches it with the user's token). */
  @Get(':id/download')
  async download(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Query() q: DownloadQuery, @Req() req: RequestWithUser, @Res() res: Response) {
    const f = await this.svc.download(t, u, id, q.version, requestMeta(req));
    sendBytes(res, f, true);
  }

  @Delete(':id')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.svc.remove(t, u, id, requestMeta(req));
  }
}

@ApiTags('consulting')
@ApiBearerAuth()
@Controller('consulting')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(...CONFIGURABLE_PRODUCTS)
@RequirePermissions('consult.dashboard.view')
export class ConsultingProjectsController {
  constructor(private readonly svc: ConsultingProjectsService) {}

  @Get('projects')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ProjectQuery) {
    return this.svc.list(t, u, q);
  }

  @Get('projects/:id')
  get(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.svc.get(t, u, id);
  }

  @Post('projects')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateProjectDto) {
    return this.svc.create(t, u, dto);
  }

  @Patch('projects/:id')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ProjectDto) {
    return this.svc.update(t, u, id, dto);
  }

  @Delete('projects/:id')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.svc.remove(t, u, id);
  }

  @Post('projects/:id/tasks')
  createTask(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CreateTaskDto) {
    return this.svc.createTask(t, u, id, dto);
  }

  @Get('tasks')
  tasks(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: TaskQuery) {
    return this.svc.tasks(t, u, q);
  }

  @Patch('tasks/:id')
  updateTask(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: TaskDto) {
    return this.svc.updateTask(t, u, id, dto);
  }

  @Delete('tasks/:id')
  removeTask(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.svc.removeTask(t, u, id);
  }
}
