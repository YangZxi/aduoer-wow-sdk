import fs from 'node:fs';
import path from 'node:path';
import { discoverWidgetsJsonSchema } from './discover-widgets-schema';
import { openApiDocument } from './openapi';

const output = path.resolve(process.cwd(), 'openapi.json');
fs.writeFileSync(output, `${JSON.stringify(openApiDocument, null, 2)}\n`, 'utf8');
fs.writeFileSync(path.resolve(process.cwd(), 'discover-widgets-v1.schema.json'), `${JSON.stringify(discoverWidgetsJsonSchema, null, 2)}\n`, 'utf8');
