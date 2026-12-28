import * as cdk from 'aws-cdk-lib';
import { loadConfig } from '../lib/config.ts';
import { createEnvironment } from '../lib/environment.ts';

const app = new cdk.App();
createEnvironment(app, loadConfig(app.node.tryGetContext('env')));
