'use strict';

const fs = require('fs');
const path = require('path');
const pkg = require('../package.json');

const SDK_ROOT = path.resolve(__dirname, '..');

// The path of a file of this package, relative to `fromDir`, with forward slashes. It goes through the node_modules
// folder of the app (../../node_modules/@shakebugs/react-native-shake/... like the paths of the React Native template),
// not through the folder a symlink of a package manager points to, so a native project made on one machine
// also builds on another. Without a node_modules folder of the app that holds this package it is the real location.
function relativeToPackageFile(fromDir, fileInPackage) {
    const absoluteFromDir = path.resolve(fromDir);
    let dir = absoluteFromDir;
    for (;;) {
        const candidate = path.join(dir, 'node_modules', pkg.name);
        if (isThisPackage(candidate)) {
            return toForwardSlashes(
                path.relative(
                    absoluteFromDir,
                    path.join(candidate, fileInPackage)
                )
            );
        }
        const parent = path.dirname(dir);
        if (parent === dir) break;
        dir = parent;
    }
    return toForwardSlashes(
        path.relative(absoluteFromDir, path.join(SDK_ROOT, fileInPackage))
    );
}

function isThisPackage(dir) {
    try {
        return fs.realpathSync(dir) === fs.realpathSync(SDK_ROOT);
    } catch {
        return false;
    }
}

function toForwardSlashes(value) {
    return value.split(path.sep).join('/');
}

module.exports = { relativeToPackageFile };
