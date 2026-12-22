// Vyutpatti Tangut Handwriting Shape Template Generator (v2)
// Renders all Unicode Tangut ideographs & components (U+17000..U+187FF, U+18800..U+18AFF, U+18D00..U+18D7F)
// via macOS CoreText at 128x128 supersampled resolution, applies 64x64 INVERSE-MAPPED Yamada Nonlinear
// Density Normalization (eliminating the blank-row / broken-stroke artifacts of 32x32 forward warping),
// followed by Zhang-Suen medial-axis skeletonization (skeletal faces) and hybrid core+skeleton projection
// (balanced contour faces), outputting zero-gap 32x32 bitpacked templates in vyutpatti/tangut-shapes-v2 format.
//
// Compile:
//   clang -O3 -fobjc-arc -framework Foundation -framework CoreText -framework CoreGraphics -lz \
//     scripts/build_vyutpatti_tangut_shapes.m -o /tmp/build_vyutpatti_tangut_shapes

#import <Foundation/Foundation.h>
#import <CoreText/CoreText.h>
#import <CoreGraphics/CoreGraphics.h>
#import <zlib.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>

#define RENDER_SIZE    128
#define WORK_SIZE      64
#define OUT_SIZE       32
#define DENSITY_BLEND  0.5
#define OPEN_PITCH     4.0

// Compute 1D stroke pitch-density along a scanline of length n (Yamada nonlinear normalization)
static void pitchDensity(const uint8_t *line, int n, double *outDensity) {
    int runStart[WORK_SIZE], runEnd[WORK_SIZE];
    double runMid[WORK_SIZE];
    int nRuns = 0;
    int start = -1;
    for (int i = 0; i < n; i++) {
        if (line[i] && start < 0) {
            start = i;
        } else if (!line[i] && start >= 0) {
            runStart[nRuns] = start;
            runEnd[nRuns] = i - 1;
            runMid[nRuns] = 0.5 * (start + i - 1);
            nRuns++;
            start = -1;
        }
    }
    if (start >= 0) {
        runStart[nRuns] = start;
        runEnd[nRuns] = n - 1;
        runMid[nRuns] = 0.5 * (start + n - 1);
        nRuns++;
    }
    double openPitch = OPEN_PITCH * (double)n;
    for (int x = 0; x < n; x++) {
        int inside = -1;
        for (int r = 0; r < nRuns; r++) {
            if (runStart[r] <= x && x <= runEnd[r]) {
                inside = r;
                break;
            }
        }
        int hasLeft = 0, hasRight = 0;
        double leftMid = 0.0, rightMid = 0.0;
        if (inside >= 0) {
            if (inside > 0) { hasLeft = 1; leftMid = runMid[inside - 1]; }
            if (inside + 1 < nRuns) { hasRight = 1; rightMid = runMid[inside + 1]; }
        } else {
            for (int r = 0; r < nRuns; r++) {
                if (runMid[r] < (double)x) { hasLeft = 1; leftMid = runMid[r]; }
                else if (runMid[r] > (double)x) { hasRight = 1; rightMid = runMid[r]; break; }
            }
        }
        double pitch = (hasLeft && hasRight) ? (rightMid - leftMid) : openPitch;
        outDensity[x] = (pitch > 1e-9) ? (1.0 / pitch) : 1.0;
    }
}

static void axisMap(const double *weights, int n, double *outMap) {
    double denom = 0.0;
    for (int i = 0; i < n - 1; i++) denom += weights[i];
    if (!(denom > 0.0)) {
        for (int i = 0; i < n; i++) outMap[i] = (double)i;
        return;
    }
    double acc = 0.0;
    for (int i = 0; i < n; i++) {
        double eq = ((double)(n - 1) * acc) / denom;
        outMap[i] = (1.0 - DENSITY_BLEND) * (double)i + DENSITY_BLEND * eq;
        if (i < n - 1) acc += weights[i];
    }
}

// Invert monotonically increasing forward map fwd[0..n-1] -> inv[0..n-1]
// so that fwd(inv[y]) == y, enabling artifact-free backward bilinear warping!
static void invertMonotonicMap(const double *fwd, int n, double *inv) {
    for (int dst = 0; dst < n; dst++) {
        double target = (double)dst;
        if (target <= fwd[0]) {
            inv[dst] = 0.0;
            continue;
        }
        if (target >= fwd[n - 1]) {
            inv[dst] = (double)(n - 1);
            continue;
        }
        int lo = 0, hi = n - 1;
        while (hi - lo > 1) {
            int mid = (lo + hi) >> 1;
            if (fwd[mid] <= target) lo = mid;
            else hi = mid;
        }
        double span = fwd[hi] - fwd[lo];
        double t = (span > 1e-9) ? ((target - fwd[lo]) / span) : 0.0;
        inv[dst] = (double)lo + t;
    }
}

// Apply inverse-mapped 64x64 Yamada Nonlinear Density Normalization to grayscale image
static void inverseDensityWarp64(const double *srcGray, double *dstGray) {
    uint8_t bin[WORK_SIZE * WORK_SIZE];
    for (int i = 0; i < WORK_SIZE * WORK_SIZE; i++) bin[i] = (srcGray[i] >= 72.0) ? 1 : 0;

    double hx[WORK_SIZE] = {0}, hy[WORK_SIZE] = {0};
    uint8_t line[WORK_SIZE];
    double dens[WORK_SIZE];

    for (int y = 0; y < WORK_SIZE; y++) {
        for (int x = 0; x < WORK_SIZE; x++) line[x] = bin[y * WORK_SIZE + x];
        pitchDensity(line, WORK_SIZE, dens);
        for (int x = 0; x < WORK_SIZE; x++) hx[x] += dens[x];
    }
    for (int x = 0; x < WORK_SIZE; x++) {
        for (int y = 0; y < WORK_SIZE; y++) line[y] = bin[y * WORK_SIZE + x];
        pitchDensity(line, WORK_SIZE, dens);
        for (int y = 0; y < WORK_SIZE; y++) hy[y] += dens[y];
    }

    double mapX[WORK_SIZE], mapY[WORK_SIZE], invX[WORK_SIZE], invY[WORK_SIZE];
    axisMap(hx, WORK_SIZE, mapX);
    axisMap(hy, WORK_SIZE, mapY);
    invertMonotonicMap(mapX, WORK_SIZE, invX);
    invertMonotonicMap(mapY, WORK_SIZE, invY);

    // Backward bilinear sampling -> mathematically guaranteed zero blank rows / zero gaps!
    for (int y = 0; y < WORK_SIZE; y++) {
        double sy = invY[y];
        int y0 = (int)floor(sy);
        double fy = sy - y0;
        if (y0 < 0) { y0 = 0; fy = 0.0; }
        if (y0 >= WORK_SIZE - 1) { y0 = WORK_SIZE - 2; fy = 1.0; }
        for (int x = 0; x < WORK_SIZE; x++) {
            double sx = invX[x];
            int x0 = (int)floor(sx);
            double fx = sx - x0;
            if (x0 < 0) { x0 = 0; fx = 0.0; }
            if (x0 >= WORK_SIZE - 1) { x0 = WORK_SIZE - 2; fx = 1.0; }
            double v00 = srcGray[y0 * WORK_SIZE + x0];
            double v10 = srcGray[y0 * WORK_SIZE + (x0 + 1)];
            double v01 = srcGray[(y0 + 1) * WORK_SIZE + x0];
            double v11 = srcGray[(y0 + 1) * WORK_SIZE + (x0 + 1)];
            double top = v00 * (1.0 - fx) + v10 * fx;
            double bot = v01 * (1.0 - fx) + v11 * fx;
            dstGray[y * WORK_SIZE + x] = top * (1.0 - fy) + bot * fy;
        }
    }
}

// Zhang-Suen topological thinning (in-place)
static void zhangSuenThin(uint8_t *img, int w, int h, int maxIters) {
    uint8_t *marker = (uint8_t *)calloc((size_t)(w * h), 1);
    for (int iter = 0; iter < maxIters; iter++) {
        int changed = 0;
        for (int step = 0; step < 2; step++) {
            memset(marker, 0, (size_t)(w * h));
            for (int y = 1; y < h - 1; y++) {
                for (int x = 1; x < w - 1; x++) {
                    int idx = y * w + x;
                    if (!img[idx]) continue;
                    int p2 = img[(y - 1) * w + x];
                    int p3 = img[(y - 1) * w + x + 1];
                    int p4 = img[y * w + x + 1];
                    int p5 = img[(y + 1) * w + x + 1];
                    int p6 = img[(y + 1) * w + x];
                    int p7 = img[(y + 1) * w + x - 1];
                    int p8 = img[y * w + x - 1];
                    int p9 = img[(y - 1) * w + x - 1];

                    int B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
                    if (B < 2 || B > 6) continue;

                    int A = (!p2 && p3) + (!p3 && p4) + (!p4 && p5) + (!p5 && p6) +
                            (!p6 && p7) + (!p7 && p8) + (!p8 && p9) + (!p9 && p2);
                    if (A != 1) continue;

                    if (step == 0) {
                        if (p2 * p4 * p6 != 0) continue;
                        if (p4 * p6 * p8 != 0) continue;
                    } else {
                        if (p2 * p4 * p8 != 0) continue;
                        if (p2 * p6 * p8 != 0) continue;
                    }
                    marker[idx] = 1;
                }
            }
            for (int i = 0; i < w * h; i++) {
                if (marker[i]) {
                    img[i] = 0;
                    changed = 1;
                }
            }
        }
        if (!changed) break;
    }
    free(marker);
}

// Gentle 1-pixel orthogonal gap healing on 32x32 grid
static void healSinglePixelGaps(uint8_t *grid, int sz) {
    uint8_t *add = (uint8_t *)calloc((size_t)(sz * sz), 1);
    for (int y = 1; y < sz - 1; y++) {
        for (int x = 1; x < sz - 1; x++) {
            int idx = y * sz + x;
            if (grid[idx]) continue;
            int up = grid[(y - 1) * sz + x];
            int dn = grid[(y + 1) * sz + x];
            int lf = grid[y * sz + (x - 1)];
            int rt = grid[y * sz + (x + 1)];
            if (up && dn && !lf && !rt) {
                int up2 = (y >= 2) ? grid[(y - 2) * sz + x] : 0;
                int dn2 = (y < sz - 2) ? grid[(y + 2) * sz + x] : 0;
                if (up2 || dn2) add[idx] = 1;
            }
            if (lf && rt && !up && !dn) {
                int lf2 = (x >= 2) ? grid[y * sz + (x - 2)] : 0;
                int rt2 = (x < sz - 2) ? grid[y * sz + (x + 2)] : 0;
                if (lf2 || rt2) add[idx] = 1;
            }
        }
    }
    for (int i = 0; i < sz * sz; i++) if (add[i]) grid[i] = 1;
    free(add);
}

static void removeIsolatedSpeckles(uint8_t *grid, int sz) {
    uint8_t *rem = (uint8_t *)calloc((size_t)(sz * sz), 1);
    for (int y = 0; y < sz; y++) {
        for (int x = 0; x < sz; x++) {
            int idx = y * sz + x;
            if (!grid[idx]) continue;
            int nb = 0;
            for (int dy = -1; dy <= 1; dy++) {
                int ny = y + dy;
                if (ny < 0 || ny >= sz) continue;
                for (int dx = -1; dx <= 1; dx++) {
                    if (dx == 0 && dy == 0) continue;
                    int nx = x + dx;
                    if (nx < 0 || nx >= sz) continue;
                    nb += grid[ny * sz + nx];
                }
            }
            if (nb == 0) rem[idx] = 1;
        }
    }
    for (int i = 0; i < sz * sz; i++) if (rem[i]) grid[i] = 0;
    free(rem);
}

static int writeGzipFile(const char *path, const uint8_t *data, size_t len) {
    gzFile gz = gzopen(path, "wb9");
    if (!gz) {
        fprintf(stderr, "Failed to open %s for gzip write\n", path);
        return -1;
    }
    size_t offset = 0;
    while (offset < len) {
        unsigned int chunk = (len - offset > 65536) ? 65536 : (unsigned int)(len - offset);
        int written = gzwrite(gz, data + offset, chunk);
        if (written <= 0) {
            gzclose(gz);
            return -1;
        }
        offset += (size_t)written;
    }
    return gzclose(gz) == Z_OK ? 0 : -1;
}

typedef enum {
    MODE_SKELETON = 0, // 64x64 Inverse-NLN + Zhang-Suen medial-axis skeleton -> 32x32
    MODE_BALANCED = 1, // 64x64 Inverse-NLN + Hybrid Core+Skeleton natural pen contour -> 32x32
} FaceMode;

static int generateFace(
    NSString *fontPath,
    NSString *faceId,
    NSString *fontLabel,
    FaceMode mode,
    NSString *outPath
) {
    NSURL *url = [NSURL fileURLWithPath:fontPath];
    CFArrayRef descs = CTFontManagerCreateFontDescriptorsFromURL((__bridge CFURLRef)url);
    if (!descs || CFArrayGetCount(descs) == 0) {
        fprintf(stderr, "Failed to load font: %s\n", fontPath.UTF8String);
        return -1;
    }
    CTFontDescriptorRef desc = (CTFontDescriptorRef)CFArrayGetValueAtIndex(descs, 0);
    CTFontRef font = CTFontCreateWithFontDescriptor(desc, 96.0, NULL);

    uint32_t *cps = (uint32_t *)malloc(8192 * sizeof(uint32_t));
    CGGlyph *glyphs = (CGGlyph *)malloc(8192 * sizeof(CGGlyph));
    int count = 0;

    uint32_t ranges[3][2] = {
        { 0x17000, 0x187FF },
        { 0x18800, 0x18AFF },
        { 0x18D00, 0x18D7F },
    };

    for (int r = 0; r < 3; r++) {
        for (uint32_t cp = ranges[r][0]; cp <= ranges[r][1]; cp++) {
            UniChar chars[2];
            CFStringGetSurrogatePairForLongCharacter(cp, chars);
            CGGlyph g[2] = {0, 0};
            if (CTFontGetGlyphsForCharacters(font, chars, g, 2) && g[0] != 0) {
                cps[count] = cp;
                glyphs[count] = g[0];
                count++;
            }
        }
    }

    uint8_t *renderBuf = (uint8_t *)calloc(RENDER_SIZE * RENDER_SIZE, 1);
    CGColorSpaceRef cs = CGColorSpaceCreateDeviceGray();
    CGContextRef ctx = CGBitmapContextCreate(
        renderBuf, RENDER_SIZE, RENDER_SIZE, 8, RENDER_SIZE, cs, kCGImageAlphaNone
    );
    CGContextSetAllowsAntialiasing(ctx, true);
    CGContextSetShouldAntialias(ctx, true);

    NSMutableString *charsStr = [NSMutableString stringWithCapacity:(NSUInteger)count * 2];
    int bytesPerChar = (OUT_SIZE * OUT_SIZE) / 8;
    uint8_t *allMasks = (uint8_t *)calloc((size_t)count * (size_t)bytesPerChar, 1);
    int emitted = 0;
    double sumInk = 0.0;

    double gray64[WORK_SIZE * WORK_SIZE];
    double warped64[WORK_SIZE * WORK_SIZE];
    uint8_t work[WORK_SIZE * WORK_SIZE];
    uint8_t out32[OUT_SIZE * OUT_SIZE];

    for (int i = 0; i < count; i++) {
        CGGlyph g = glyphs[i];
        CGRect bbox = CTFontGetBoundingRectsForGlyphs(font, kCTFontOrientationDefault, &g, NULL, 1);
        if (bbox.size.width <= 0.5 || bbox.size.height <= 0.5) continue;

        memset(renderBuf, 0, RENDER_SIZE * RENDER_SIZE);
        CGFloat pad = 8.0;
        CGFloat avail = RENDER_SIZE - 2.0 * pad;
        CGFloat maxDim = fmax(bbox.size.width, bbox.size.height);
        CGFloat scale = avail / maxDim;

        CGFloat drawW = bbox.size.width * scale;
        CGFloat drawH = bbox.size.height * scale;
        CGFloat tx = (RENDER_SIZE - drawW) * 0.5 - bbox.origin.x * scale;
        CGFloat ty = (RENDER_SIZE - drawH) * 0.5 - bbox.origin.y * scale;

        CGContextSaveGState(ctx);
        CGContextSetGrayFillColor(ctx, 1.0, 1.0);
        CGContextTranslateCTM(ctx, tx, ty);
        CGContextScaleCTM(ctx, scale, scale);
        CGPoint pt = CGPointZero;
        CTFontDrawGlyphs(font, &g, &pt, 1, ctx);
        CGContextRestoreGState(ctx);

        int minX = RENDER_SIZE, maxX = -1, minY = RENDER_SIZE, maxY = -1;
        for (int y = 0; y < RENDER_SIZE; y++) {
            for (int x = 0; x < RENDER_SIZE; x++) {
                if (renderBuf[y * RENDER_SIZE + x] > 40) {
                    if (x < minX) minX = x;
                    if (x > maxX) maxX = x;
                    if (y < minY) minY = y;
                    if (y > maxY) maxY = y;
                }
            }
        }
        if (maxX < minX || maxY < minY) continue;

        double bw = (double)(maxX - minX + 1);
        double bh = (double)(maxY - minY + 1);
        double wPad = 2.0; // Matches FIT=30 on 32x32 (1px margin -> 2px on 64x64)
        double wAvail = WORK_SIZE - 2.0 * wPad;
        double wScale = wAvail / fmax(bw, bh);
        double ox = (WORK_SIZE - bw * wScale) * 0.5;
        double oy = (WORK_SIZE - bh * wScale) * 0.5;

        // Bilinear resample 128x128 -> continuous 64x64 grayscale
        for (int wy = 0; wy < WORK_SIZE; wy++) {
            double sy = (wy + 0.5 - oy) / wScale + minY - 0.5;
            int y0 = (int)floor(sy);
            double fy = sy - y0;
            for (int wx = 0; wx < WORK_SIZE; wx++) {
                double sx = (wx + 0.5 - ox) / wScale + minX - 0.5;
                int x0 = (int)floor(sx);
                double fx = sx - x0;
                double val = 0.0;
                for (int dy = 0; dy <= 1; dy++) {
                    int ry = y0 + dy;
                    if (ry < 0 || ry >= RENDER_SIZE) continue;
                    double wyf = dy ? fy : (1.0 - fy);
                    for (int dx = 0; dx <= 1; dx++) {
                        int rx = x0 + dx;
                        if (rx < 0 || rx >= RENDER_SIZE) continue;
                        double wxf = dx ? fx : (1.0 - fx);
                        val += renderBuf[ry * RENDER_SIZE + rx] * wxf * wyf;
                    }
                }
                gray64[wy * WORK_SIZE + wx] = val;
            }
        }

        // Apply 64x64 INVERSE-MAPPED Yamada Nonlinear Density Normalization
        // (exact match to rasterizeStrokes NLN, with zero blank rows or dropped strokes!)
        inverseDensityWarp64(gray64, warped64);

        double thresh = (mode == MODE_SKELETON) ? 58.0 : 104.0;
        for (int c = 0; c < WORK_SIZE * WORK_SIZE; c++) {
            work[c] = (warped64[c] >= thresh) ? 1 : 0;
        }

        if (mode == MODE_SKELETON) {
            zhangSuenThin(work, WORK_SIZE, WORK_SIZE, 20);
            memset(out32, 0, sizeof(out32));
            for (int y = 0; y < OUT_SIZE; y++) {
                for (int x = 0; x < OUT_SIZE; x++) {
                    int hit = work[(2 * y) * WORK_SIZE + (2 * x)] |
                              work[(2 * y) * WORK_SIZE + (2 * x + 1)] |
                              work[(2 * y + 1) * WORK_SIZE + (2 * x)] |
                              work[(2 * y + 1) * WORK_SIZE + (2 * x + 1)];
                    out32[y * OUT_SIZE + x] = (uint8_t)hit;
                }
            }
            zhangSuenThin(out32, OUT_SIZE, OUT_SIZE, 1);
            healSinglePixelGaps(out32, OUT_SIZE);
            removeIsolatedSpeckles(out32, OUT_SIZE);
        } else {
            uint8_t skel64[WORK_SIZE * WORK_SIZE];
            memcpy(skel64, work, sizeof(work));
            zhangSuenThin(skel64, WORK_SIZE, WORK_SIZE, 20);

            memset(out32, 0, sizeof(out32));
            for (int y = 0; y < OUT_SIZE; y++) {
                for (int x = 0; x < OUT_SIZE; x++) {
                    int core = work[(2 * y) * WORK_SIZE + (2 * x)] +
                               work[(2 * y) * WORK_SIZE + (2 * x + 1)] +
                               work[(2 * y + 1) * WORK_SIZE + (2 * x)] +
                               work[(2 * y + 1) * WORK_SIZE + (2 * x + 1)];
                    int sk = skel64[(2 * y) * WORK_SIZE + (2 * x)] |
                             skel64[(2 * y) * WORK_SIZE + (2 * x + 1)] |
                             skel64[(2 * y + 1) * WORK_SIZE + (2 * x)] |
                             skel64[(2 * y + 1) * WORK_SIZE + (2 * x + 1)];
                    out32[y * OUT_SIZE + x] = (core >= 3 || sk) ? 1 : 0;
                }
            }
            healSinglePixelGaps(out32, OUT_SIZE);
            removeIsolatedSpeckles(out32, OUT_SIZE);
        }

        uint8_t *dst = allMasks + (size_t)emitted * (size_t)bytesPerChar;
        int inkPx = 0;
        for (int c = 0; c < OUT_SIZE * OUT_SIZE; c++) {
            if (out32[c]) {
                dst[c >> 3] |= (uint8_t)(1u << (c & 7));
                inkPx++;
            }
        }
        if (inkPx < 4) continue;
        sumInk += inkPx;

        UniChar pair[2];
        CFStringGetSurrogatePairForLongCharacter(cps[i], pair);
        [charsStr appendString:[NSString stringWithCharacters:pair length:2]];
        emitted++;
    }

    NSDictionary *headerObj = @{
        @"format": @"vyutpatti/tangut-shapes-v2",
        @"size": @(OUT_SIZE),
        @"face": faceId,
        @"font": fontLabel,
        @"mode": (mode == MODE_SKELETON ? @"inv-nln-skeleton-zs64" : @"inv-nln-hybrid-contour"),
        @"chars": charsStr,
    };
    NSError *jsonErr = nil;
    NSData *headerData = [NSJSONSerialization dataWithJSONObject:headerObj options:0 error:&jsonErr];
    if (!headerData) {
        fprintf(stderr, "JSON serialization failed: %s\n", jsonErr.localizedDescription.UTF8String);
        return -1;
    }

    uint32_t hlen = (uint32_t)headerData.length;
    size_t maskBytes = (size_t)emitted * (size_t)bytesPerChar;
    size_t totalBytes = 4 + hlen + maskBytes;
    uint8_t *blob = (uint8_t *)malloc(totalBytes);
    blob[0] = (uint8_t)(hlen & 0xFF);
    blob[1] = (uint8_t)((hlen >> 8) & 0xFF);
    blob[2] = (uint8_t)((hlen >> 16) & 0xFF);
    blob[3] = (uint8_t)((hlen >> 24) & 0xFF);
    memcpy(blob + 4, headerData.bytes, hlen);
    memcpy(blob + 4 + hlen, allMasks, maskBytes);

    int rc = writeGzipFile(outPath.UTF8String, blob, totalBytes);
    printf("Generated %s (%s): %d glyphs, avg_ink=%.1f/1024 (%.1f%%), raw=%zu B\n",
           faceId.UTF8String, outPath.UTF8String, emitted,
           sumInk / fmax(1, emitted), (sumInk / fmax(1, emitted)) / 10.24, totalBytes);

    free(blob);
    free(allMasks);
    free(cps);
    free(glyphs);
    CGContextRelease(ctx);
    CGColorSpaceRelease(cs);
    free(renderBuf);
    CFRelease(font);
    CFRelease(descs);
    return rc;
}

int main(int argc, char **argv) {
    @autoreleasepool {
        NSString *outDir = (argc >= 2) ? [NSString stringWithUTF8String:argv[1]] : @"/tmp/vyutpatti-shapes";
        [[NSFileManager defaultManager] createDirectoryAtPath:outDir
                                  withIntermediateDirectories:YES
                                                   attributes:nil
                                                        error:nil];

        NSString *homeFonts = [NSHomeDirectory() stringByAppendingPathComponent:@"Library/Fonts"];
        NSString *envN4694 = NSProcessInfo.processInfo.environment[@"VYUTPATTI_FONT_N4694"];
        NSString *envNoto  = NSProcessInfo.processInfo.environment[@"VYUTPATTI_FONT_NOTO"];
        NSString *n4694 = (argc >= 3) ? [NSString stringWithUTF8String:argv[2]]
                        : (envN4694.length ? envN4694 : [homeFonts stringByAppendingPathComponent:@"Tangut N4694 V3.10.ttf"]);
        NSString *noto  = (argc >= 4) ? [NSString stringWithUTF8String:argv[3]]
                        : (envNoto.length ? envNoto : [homeFonts stringByAppendingPathComponent:@"NotoSerifTangut-Regular_hinted.otf"]);

        if (generateFace(n4694, @"n4694-skel", @"Tangut N4694 (Vyutpatti Skeleton)", MODE_SKELETON,
                         [outDir stringByAppendingPathComponent:@"vyutpatti-shapes-n4694-skel.bin.gz"]) != 0) return 1;
        if (generateFace(noto,  @"noto-skel",  @"Noto Serif Tangut (Vyutpatti Skeleton)", MODE_SKELETON,
                         [outDir stringByAppendingPathComponent:@"vyutpatti-shapes-noto-skel.bin.gz"]) != 0) return 1;
        if (generateFace(n4694, @"n4694-ink",  @"Tangut N4694 (Vyutpatti Contour)", MODE_BALANCED,
                         [outDir stringByAppendingPathComponent:@"vyutpatti-shapes-n4694-ink.bin.gz"]) != 0) return 1;
        if (generateFace(noto,  @"noto-ink",   @"Noto Serif Tangut (Vyutpatti Contour)", MODE_BALANCED,
                         [outDir stringByAppendingPathComponent:@"vyutpatti-shapes-noto-ink.bin.gz"]) != 0) return 1;
    }
    return 0;
}
