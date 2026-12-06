import {Platform} from 'react-native';

const mapCanvasModule = Platform.OS === 'web'
    ? require('./MapCanvas.web')
    : require('./MapCanvas.native');

export type {MapCanvasHandle, MapCanvasProps} from './MapCanvas.native';

export default mapCanvasModule.default;
