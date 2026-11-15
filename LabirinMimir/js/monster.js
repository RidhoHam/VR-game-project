// Procedural 3D Chimera Entity with tri-reference portrait blending and vertex morph targets.

let monsterGroup, headGroup, neckJoint, torsoGroup;
let headMesh, headHullMesh, headBasePositions, headScarePositions, headRoarPositions;
let faceCanvasA, faceCanvasB, faceCanvasC, faceBlendCanvas, faceBlendCtx, faceDynamicTexture;
let lastBlendedMorph = -1, lastBlendedRoar = -1;
let leftEyeGroup, rightEyeGroup, leftPupilMesh, rightPupilMesh;
let leftBrowMesh, rightBrowMesh, leftUpperLid, leftLowerLid, rightUpperLid, rightLowerLid;
let leftSquintCreaseMesh, rightSquintCreaseMesh, mouthCavityMesh, tongueGroup, tongueMesh, lowerLipRollMesh, foreheadBangsGroup;
let cutoutHullMaterials = [];
let secondaryEyes = [];
let spiderLimbs = [];
let tendrils = [];
let spineSegments = [];

function initDualFaceTextures() {
    faceCanvasA = document.createElement('canvas');
    faceCanvasA.width = 1024;
    faceCanvasA.height = 1024;
    drawReferenceFaceA(faceCanvasA.getContext('2d'));

    faceCanvasB = document.createElement('canvas');
    faceCanvasB.width = 1024;
    faceCanvasB.height = 1024;
    drawReferenceFaceB(faceCanvasB.getContext('2d'));

    faceCanvasC = document.createElement('canvas');
    faceCanvasC.width = 1024;
    faceCanvasC.height = 1024;
    drawReferenceFaceC(faceCanvasC.getContext('2d'));

    faceBlendCanvas = document.createElement('canvas');
    faceBlendCanvas.width = 1024;
    faceBlendCanvas.height = 1024;
    faceBlendCtx = faceBlendCanvas.getContext('2d');
    faceBlendCtx.drawImage(faceCanvasA, 0, 0);

    faceDynamicTexture = new THREE.CanvasTexture(faceBlendCanvas);
    faceDynamicTexture.needsUpdate = true;
    return faceDynamicTexture;
}

function updateBlendedFaceTexture(scareAmount, roarAmount) {
    if (
        !faceBlendCtx ||
        (Math.abs(scareAmount - lastBlendedMorph) < 0.012 && Math.abs(roarAmount - lastBlendedRoar) < 0.012)
    ) {
        return;
    }
    lastBlendedMorph = scareAmount;
    lastBlendedRoar = roarAmount;

    faceBlendCtx.globalAlpha = 1.0;
    faceBlendCtx.drawImage(faceCanvasA, 0, 0);

    if (scareAmount > 0.005) {
        faceBlendCtx.globalAlpha = THREE.MathUtils.clamp(scareAmount, 0, 1);
        faceBlendCtx.drawImage(faceCanvasB, 0, 0);
    }
    if (roarAmount > 0.005) {
        faceBlendCtx.globalAlpha = THREE.MathUtils.clamp(roarAmount, 0, 1);
        faceBlendCtx.drawImage(faceCanvasC, 0, 0);
    }
    faceBlendCtx.globalAlpha = 1.0;
    faceDynamicTexture.needsUpdate = true;
}

function drawReferenceFaceA(ctx) {
    ctx.fillStyle = '#d9b999';
    ctx.fillRect(0, 0, 1024, 1024);

    const sideLight = ctx.createLinearGradient(170, 180, 830, 640);
    sideLight.addColorStop(0.0, 'rgba(255, 243, 226, 0.58)');
    sideLight.addColorStop(0.42, 'rgba(230, 194, 158, 0.16)');
    sideLight.addColorStop(0.75, 'rgba(92, 70, 44, 0.48)');
    sideLight.addColorStop(1.0, 'rgba(50, 36, 22, 0.74)');
    ctx.fillStyle = sideLight;
    ctx.fillRect(0, 0, 1024, 1024);

    const templeGlow = ctx.createRadialGradient(360, 340, 20, 360, 340, 220);
    templeGlow.addColorStop(0, 'rgba(255, 248, 238, 0.42)');
    templeGlow.addColorStop(1, 'rgba(255, 248, 238, 0)');
    ctx.fillStyle = templeGlow;
    ctx.fillRect(0, 0, 1024, 1024);

    const cheekWarmth = ctx.createRadialGradient(380, 565, 20, 380, 565, 175);
    cheekWarmth.addColorStop(0, 'rgba(245, 190, 165, 0.26)');
    cheekWarmth.addColorStop(1, 'rgba(245, 190, 165, 0)');
    ctx.fillStyle = cheekWarmth;
    ctx.fillRect(0, 0, 1024, 1024);

    const leftEyeShadow = ctx.createRadialGradient(415, 468, 8, 415, 468, 76);
    leftEyeShadow.addColorStop(0, 'rgba(46, 30, 20, 0.68)');
    leftEyeShadow.addColorStop(0.6, 'rgba(75, 50, 35, 0.32)');
    leftEyeShadow.addColorStop(1, 'rgba(75, 50, 35, 0)');
    ctx.fillStyle = leftEyeShadow;
    ctx.fillRect(0, 0, 1024, 1024);

    const rightEyeShadow = ctx.createRadialGradient(608, 455, 12, 608, 455, 88);
    rightEyeShadow.addColorStop(0, 'rgba(38, 24, 16, 0.72)');
    rightEyeShadow.addColorStop(0.58, 'rgba(68, 46, 30, 0.38)');
    rightEyeShadow.addColorStop(1, 'rgba(68, 46, 30, 0)');
    ctx.fillStyle = rightEyeShadow;
    ctx.fillRect(0, 0, 1024, 1024);

    const noseHighlight = ctx.createLinearGradient(482, 435, 548, 625);
    noseHighlight.addColorStop(0, 'rgba(255, 240, 220, 0.48)');
    noseHighlight.addColorStop(0.55, 'rgba(242, 206, 174, 0.28)');
    noseHighlight.addColorStop(1, 'rgba(82, 55, 38, 0.45)');
    ctx.fillStyle = noseHighlight;
    ctx.beginPath();
    ctx.ellipse(508, 548, 38, 96, -0.03, 0, Math.PI * 2);
    ctx.fill();

    const tipGlow = ctx.createRadialGradient(506, 602, 4, 506, 602, 38);
    tipGlow.addColorStop(0, 'rgba(255, 238, 220, 0.42)');
    tipGlow.addColorStop(1, 'rgba(255, 238, 220, 0)');
    ctx.fillStyle = tipGlow;
    ctx.fillRect(460, 560, 100, 90);

    ctx.fillStyle = 'rgba(42, 24, 16, 0.68)';
    ctx.beginPath();
    ctx.ellipse(484, 628, 16, 9, 0.25, 0, Math.PI * 2);
    ctx.ellipse(536, 628, 17, 9, -0.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(75, 48, 34, 0.36)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(456, 610);
    ctx.quadraticCurveTo(434, 665, 444, 715);
    ctx.stroke();

    ctx.fillStyle = 'rgba(156, 102, 92, 0.74)';
    ctx.beginPath();
    ctx.moveTo(445, 706);
    ctx.quadraticCurveTo(485, 692, 510, 698);
    ctx.quadraticCurveTo(535, 692, 578, 702);
    ctx.quadraticCurveTo(512, 714, 445, 706);
    ctx.fill();

    const lowerLipGrad = ctx.createLinearGradient(450, 706, 450, 740);
    lowerLipGrad.addColorStop(0, 'rgba(198, 134, 120, 0.80)');
    lowerLipGrad.addColorStop(1, 'rgba(130, 84, 72, 0.55)');
    ctx.fillStyle = lowerLipGrad;
    ctx.beginPath();
    ctx.moveTo(448, 707);
    ctx.quadraticCurveTo(512, 742, 576, 703);
    ctx.quadraticCurveTo(512, 714, 448, 707);
    ctx.fill();

    ctx.strokeStyle = 'rgba(52, 26, 22, 0.84)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(442, 708);
    ctx.quadraticCurveTo(510, 714, 582, 699);
    ctx.stroke();

    const chinShadow = ctx.createRadialGradient(512, 755, 5, 512, 755, 55);
    chinShadow.addColorStop(0, 'rgba(68, 45, 32, 0.42)');
    chinShadow.addColorStop(1, 'rgba(68, 45, 32, 0)');
    ctx.fillStyle = chinShadow;
    ctx.fillRect(440, 720, 150, 80);

    addSkinPoreDetail(ctx);
}

function drawReferenceFaceB(ctx) {
    ctx.fillStyle = '#d7ac84';
    ctx.fillRect(0, 0, 1024, 1024);

    const lightGrad = ctx.createLinearGradient(220, 320, 780, 560);
    lightGrad.addColorStop(0.0, 'rgba(98, 62, 38, 0.42)');
    lightGrad.addColorStop(0.45, 'rgba(218, 172, 132, 0.12)');
    lightGrad.addColorStop(0.82, 'rgba(255, 232, 208, 0.46)');
    lightGrad.addColorStop(1.0, 'rgba(255, 240, 224, 0.55)');
    ctx.fillStyle = lightGrad;
    ctx.fillRect(0, 0, 1024, 1024);

    const leftSquintBag = ctx.createRadialGradient(416, 482, 6, 416, 482, 72);
    leftSquintBag.addColorStop(0, 'rgba(95, 56, 36, 0.65)');
    leftSquintBag.addColorStop(0.55, 'rgba(135, 85, 55, 0.32)');
    leftSquintBag.addColorStop(1, 'rgba(135, 85, 55, 0)');
    ctx.fillStyle = leftSquintBag;
    ctx.fillRect(330, 410, 175, 145);

    ctx.strokeStyle = 'rgba(32, 16, 10, 0.92)';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(368, 480);
    ctx.quadraticCurveTo(418, 462, 462, 476);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(110, 68, 45, 0.58)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(375, 496);
    ctx.quadraticCurveTo(418, 485, 458, 492);
    ctx.stroke();

    const rightHood = ctx.createRadialGradient(608, 452, 10, 608, 452, 86);
    rightHood.addColorStop(0, 'rgba(72, 42, 28, 0.68)');
    rightHood.addColorStop(0.65, 'rgba(115, 72, 48, 0.32)');
    rightHood.addColorStop(1, 'rgba(115, 72, 48, 0)');
    ctx.fillStyle = rightHood;
    ctx.fillRect(515, 370, 190, 165);

    ctx.strokeStyle = 'rgba(58, 32, 20, 0.78)';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(556, 438);
    ctx.quadraticCurveTo(608, 418, 658, 442);
    ctx.stroke();

    const noseShadowSide = ctx.createRadialGradient(475, 565, 10, 475, 565, 75);
    noseShadowSide.addColorStop(0, 'rgba(92, 55, 34, 0.45)');
    noseShadowSide.addColorStop(1, 'rgba(92, 55, 34, 0)');
    ctx.fillStyle = noseShadowSide;
    ctx.fillRect(410, 480, 140, 165);

    ctx.strokeStyle = 'rgba(255, 248, 236, 0.85)';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(514, 482);
    ctx.quadraticCurveTo(508, 535, 504, 578);
    ctx.stroke();

    const noseTipBead = ctx.createRadialGradient(504, 606, 2, 504, 606, 28);
    noseTipBead.addColorStop(0, 'rgba(255, 252, 245, 0.92)');
    noseTipBead.addColorStop(0.45, 'rgba(255, 228, 198, 0.48)');
    noseTipBead.addColorStop(1, 'rgba(255, 228, 198, 0)');
    ctx.fillStyle = noseTipBead;
    ctx.fillRect(470, 575, 70, 65);

    ctx.fillStyle = 'rgba(36, 18, 12, 0.82)';
    ctx.beginPath();
    ctx.ellipse(480, 634, 18, 10, 0.28, 0, Math.PI * 2);
    ctx.ellipse(536, 632, 19, 10, -0.28, 0, Math.PI * 2);
    ctx.fill();

    const philtrumGrad = ctx.createLinearGradient(450, 640, 575, 710);
    philtrumGrad.addColorStop(0, 'rgba(88, 58, 42, 0.38)');
    philtrumGrad.addColorStop(0.5, 'rgba(72, 46, 34, 0.45)');
    philtrumGrad.addColorStop(1, 'rgba(88, 58, 42, 0.35)');
    ctx.fillStyle = philtrumGrad;
    ctx.beginPath();
    ctx.ellipse(512, 678, 68, 36, 0, 0, Math.PI * 2);
    ctx.fill();

    const leftDimple = ctx.createRadialGradient(422, 718, 4, 422, 718, 56);
    leftDimple.addColorStop(0, 'rgba(76, 44, 28, 0.68)');
    leftDimple.addColorStop(1, 'rgba(76, 44, 28, 0)');
    ctx.fillStyle = leftDimple;
    ctx.fillRect(360, 660, 120, 120);

    const rightDimple = ctx.createRadialGradient(602, 712, 4, 602, 712, 62);
    rightDimple.addColorStop(0, 'rgba(82, 48, 30, 0.72)');
    rightDimple.addColorStop(1, 'rgba(82, 48, 30, 0)');
    ctx.fillStyle = rightDimple;
    ctx.fillRect(540, 650, 130, 130);

    ctx.strokeStyle = 'rgba(68, 38, 24, 0.55)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(445, 655);
    ctx.quadraticCurveTo(426, 712, 442, 765);
    ctx.moveTo(578, 650);
    ctx.quadraticCurveTo(598, 708, 580, 762);
    ctx.stroke();

    ctx.fillStyle = 'rgba(48, 18, 18, 0.9)';
    ctx.beginPath();
    ctx.ellipse(512, 736, 62, 38, -0.04, 0, Math.PI * 2);
    ctx.fill();

    const tongueGrad = ctx.createLinearGradient(465, 705, 555, 778);
    tongueGrad.addColorStop(0.0, '#d46a76');
    tongueGrad.addColorStop(0.45, '#f08c98');
    tongueGrad.addColorStop(0.85, '#e27684');
    tongueGrad.addColorStop(1.0, '#b85260');
    ctx.fillStyle = tongueGrad;
    ctx.beginPath();
    ctx.ellipse(514, 738, 54, 32, -0.05, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(138, 46, 58, 0.65)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(468, 730);
    ctx.quadraticCurveTo(514, 744, 560, 724);
    ctx.stroke();

    const tongueSheen = ctx.createRadialGradient(524, 756, 3, 524, 756, 36);
    tongueSheen.addColorStop(0, 'rgba(255, 235, 240, 0.78)');
    tongueSheen.addColorStop(0.5, 'rgba(255, 195, 205, 0.35)');
    tongueSheen.addColorStop(1, 'rgba(255, 195, 205, 0)');
    ctx.fillStyle = tongueSheen;
    ctx.fillRect(470, 720, 105, 70);

    const chinCrease = ctx.createRadialGradient(512, 804, 6, 512, 804, 64);
    chinCrease.addColorStop(0, 'rgba(72, 42, 26, 0.62)');
    chinCrease.addColorStop(1, 'rgba(72, 42, 26, 0)');
    ctx.fillStyle = chinCrease;
    ctx.fillRect(435, 765, 155, 90);

    addSkinPoreDetail(ctx);
}

function drawReferenceFaceC(ctx) {
    ctx.fillStyle = '#d6ad88';
    ctx.fillRect(0, 0, 1024, 1024);

    const faceGrad = ctx.createLinearGradient(200, 220, 824, 780);
    faceGrad.addColorStop(0.0, 'rgba(255, 236, 214, 0.38)');
    faceGrad.addColorStop(0.5, 'rgba(218, 172, 134, 0.12)');
    faceGrad.addColorStop(1.0, 'rgba(84, 52, 34, 0.48)');
    ctx.fillStyle = faceGrad;
    ctx.fillRect(0, 0, 1024, 1024);

    const foreheadShine = ctx.createRadialGradient(502, 355, 10, 502, 355, 170);
    foreheadShine.addColorStop(0, 'rgba(255, 248, 238, 0.55)');
    foreheadShine.addColorStop(0.6, 'rgba(255, 232, 205, 0.20)');
    foreheadShine.addColorStop(1, 'rgba(255, 232, 205, 0)');
    ctx.fillStyle = foreheadShine;
    ctx.fillRect(300, 180, 420, 320);

    const glabellaShadow = ctx.createRadialGradient(512, 412, 8, 512, 412, 68);
    glabellaShadow.addColorStop(0, 'rgba(72, 38, 22, 0.72)');
    glabellaShadow.addColorStop(0.6, 'rgba(112, 65, 42, 0.35)');
    glabellaShadow.addColorStop(1, 'rgba(112, 65, 42, 0)');
    ctx.fillStyle = glabellaShadow;
    ctx.fillRect(430, 340, 165, 145);

    ctx.strokeStyle = 'rgba(54, 26, 15, 0.85)';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(486, 378);
    ctx.quadraticCurveTo(494, 412, 488, 442);
    ctx.moveTo(536, 376);
    ctx.quadraticCurveTo(528, 412, 534, 442);
    ctx.moveTo(476, 444);
    ctx.quadraticCurveTo(512, 434, 548, 444);
    ctx.stroke();

    const eyeCenters = [
        { x: 408, y: 468, tilt: 0.08 },
        { x: 614, y: 468, tilt: -0.08 }
    ];
    eyeCenters.forEach(ec => {
        const socketGrad = ctx.createRadialGradient(ec.x, ec.y, 8, ec.x, ec.y, 78);
        socketGrad.addColorStop(0, 'rgba(65, 34, 20, 0.74)');
        socketGrad.addColorStop(0.65, 'rgba(115, 68, 44, 0.36)');
        socketGrad.addColorStop(1, 'rgba(115, 68, 44, 0)');
        ctx.fillStyle = socketGrad;
        ctx.fillRect(ec.x - 85, ec.y - 75, 170, 155);

        ctx.strokeStyle = 'rgba(24, 10, 6, 0.95)';
        ctx.lineWidth = 9.5;
        ctx.beginPath();
        ctx.moveTo(ec.x - 52, ec.y + (ec.tilt > 0 ? 6 : -4));
        ctx.quadraticCurveTo(ec.x, ec.y - 12, ec.x + 52, ec.y + (ec.tilt > 0 ? -4 : 6));
        ctx.stroke();

        const bagHighlight = ctx.createLinearGradient(ec.x, ec.y + 4, ec.x, ec.y + 42);
        bagHighlight.addColorStop(0, 'rgba(255, 226, 198, 0.58)');
        bagHighlight.addColorStop(0.65, 'rgba(185, 132, 96, 0.25)');
        bagHighlight.addColorStop(1, 'rgba(78, 42, 26, 0.65)');
        ctx.fillStyle = bagHighlight;
        ctx.beginPath();
        ctx.ellipse(ec.x, ec.y + 22, 48, 16, ec.tilt * 0.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(72, 38, 22, 0.72)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(ec.x - 46, ec.y + 34);
        ctx.quadraticCurveTo(ec.x, ec.y + 46, ec.x + 46, ec.y + 32);
        ctx.stroke();
    });

    const noseBridgeShine = ctx.createLinearGradient(490, 448, 535, 595);
    noseBridgeShine.addColorStop(0, 'rgba(255, 238, 218, 0.52)');
    noseBridgeShine.addColorStop(0.65, 'rgba(245, 205, 172, 0.35)');
    noseBridgeShine.addColorStop(1, 'rgba(92, 54, 34, 0.55)');
    ctx.fillStyle = noseBridgeShine;
    ctx.beginPath();
    ctx.ellipse(512, 532, 42, 82, 0, 0, Math.PI * 2);
    ctx.fill();

    const cheekShineL = ctx.createRadialGradient(368, 548, 8, 368, 548, 72);
    cheekShineL.addColorStop(0, 'rgba(255, 240, 222, 0.42)');
    cheekShineL.addColorStop(1, 'rgba(255, 240, 222, 0)');
    ctx.fillStyle = cheekShineL;
    ctx.fillRect(290, 470, 160, 160);

    const cheekShineR = ctx.createRadialGradient(648, 548, 8, 648, 548, 72);
    cheekShineR.addColorStop(0, 'rgba(255, 240, 222, 0.38)');
    cheekShineR.addColorStop(1, 'rgba(255, 240, 222, 0)');
    ctx.fillStyle = cheekShineR;
    ctx.fillRect(570, 470, 160, 160);

    ctx.fillStyle = 'rgba(32, 14, 10, 0.88)';
    ctx.beginPath();
    ctx.ellipse(478, 598, 20, 12, 0.32, 0, Math.PI * 2);
    ctx.ellipse(546, 598, 20, 12, -0.32, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(74, 40, 24, 0.78)';
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.moveTo(444, 582);
    ctx.quadraticCurveTo(408, 648, 416, 738);
    ctx.moveTo(580, 582);
    ctx.quadraticCurveTo(616, 648, 608, 738);
    ctx.stroke();

    const lipBorderGrad = ctx.createLinearGradient(512, 636, 512, 838);
    lipBorderGrad.addColorStop(0.0, '#a65858');
    lipBorderGrad.addColorStop(0.5, '#b86468');
    lipBorderGrad.addColorStop(1.0, '#c8747c');
    ctx.fillStyle = lipBorderGrad;
    ctx.beginPath();
    ctx.roundRect(432, 642, 160, 192, [48, 48, 62, 62]);
    ctx.fill();

    ctx.fillStyle = '#190709';
    ctx.beginPath();
    ctx.roundRect(446, 656, 132, 162, [38, 38, 52, 52]);
    ctx.fill();

    ctx.strokeStyle = 'rgba(75, 28, 32, 0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(462, 678);
    ctx.quadraticCurveTo(512, 668, 562, 678);
    ctx.stroke();

    const roarTongueGrad = ctx.createLinearGradient(512, 695, 512, 814);
    roarTongueGrad.addColorStop(0.0, '#9e4852');
    roarTongueGrad.addColorStop(0.35, '#d67480');
    roarTongueGrad.addColorStop(0.75, '#e68c96');
    roarTongueGrad.addColorStop(1.0, '#c86874');
    ctx.fillStyle = roarTongueGrad;
    ctx.beginPath();
    ctx.roundRect(452, 702, 120, 110, [28, 28, 46, 46]);
    ctx.fill();

    const wetSheen = ctx.createRadialGradient(512, 786, 4, 512, 786, 48);
    wetSheen.addColorStop(0, 'rgba(255, 238, 240, 0.82)');
    wetSheen.addColorStop(0.55, 'rgba(255, 200, 210, 0.38)');
    wetSheen.addColorStop(1, 'rgba(255, 200, 210, 0)');
    ctx.fillStyle = wetSheen;
    ctx.fillRect(455, 745, 114, 68);

    ctx.strokeStyle = 'rgba(255, 220, 225, 0.65)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(464, 822);
    ctx.quadraticCurveTo(512, 836, 560, 822);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(68, 38, 24, 0.68)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(445, 868);
    ctx.quadraticCurveTo(512, 892, 579, 868);
    ctx.stroke();

    addSkinPoreDetail(ctx);
}

function addSkinPoreDetail(ctx) {
    for (let i = 0; i < 4500; i++) {
        const x = Math.random() * 1024;
        const y = Math.random() * 1024;
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(40,25,15,0.03)';
        ctx.fillRect(x, y, 2, 2);
    }
}

function addWhiteCutoutHull(parentMesh, thickness = 0.045) {
    const hullMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.BackSide
    });
    cutoutHullMaterials.push(hullMat);

    const hullMesh = new THREE.Mesh(parentMesh.geometry, hullMat);
    hullMesh.scale.setScalar(1 + thickness);
    parentMesh.add(hullMesh);
    return hullMesh;
}

function createSculptedHeadGeometry() {
    const geo = new THREE.SphereGeometry(0.68, 64, 64);
    geo.rotateY(-Math.PI / 2);

    const pos = geo.attributes.position;
    headBasePositions = new Float32Array(pos.count * 3);
    headScarePositions = new Float32Array(pos.count * 3);
    headRoarPositions = new Float32Array(pos.count * 3);

    const v = new THREE.Vector3();
    const vScare = new THREE.Vector3();
    const vRoar = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);

        const ny = v.y / 0.68;
        const nx = v.x / 0.68;
        const nz = v.z / 0.68;

        v.y *= 1.24;
        v.x *= 0.94;
        v.z *= 1.02;

        if (ny < 0) {
            const jawTaper = 1.0 - Math.pow(Math.abs(ny), 1.45) * 0.34;
            v.x *= jawTaper;
            v.z *= (1.0 - Math.pow(Math.abs(ny), 1.8) * 0.18);

            if (nz > 0.2 && ny > -0.65 && ny < -0.1) {
                const cheekFactor = Math.exp(-Math.pow((Math.abs(nx) - 0.45) * 3.2, 2)) *
                                    Math.exp(-Math.pow((ny + 0.32) * 3.5, 2));
                v.x += Math.sign(nx) * cheekFactor * 0.065;
                v.z += cheekFactor * 0.045;
            }

            if (nz > 0.3 && ny < -0.65 && Math.abs(nx) < 0.35) {
                const chinBump = Math.exp(-Math.pow(nx * 4.5, 2)) * Math.exp(-Math.pow((ny + 0.82) * 5.0, 2));
                v.z += chinBump * 0.055;
            }
        }

        if (nz > 0.35) {
            const noseX = Math.exp(-Math.pow(nx * 6.2, 2));
            if (ny > -0.28 && ny < 0.22) {
                const noseProfile = Math.max(0, 1.0 - Math.abs(ny + 0.14) * 3.6);
                v.z += noseX * noseProfile * 0.162;
            }
            if (ny > -0.24 && ny < -0.06 && Math.abs(nx) < 0.16) {
                const tipSphere = Math.exp(-Math.pow(nx * 9.5, 2)) * Math.exp(-Math.pow((ny + 0.15) * 12, 2));
                v.z += tipSphere * 0.042;
            }
            if (ny > -0.26 && ny < -0.10 && Math.abs(nx) > 0.06 && Math.abs(nx) < 0.22) {
                const wing = Math.exp(-Math.pow((Math.abs(nx) - 0.13) * 14, 2)) *
                             Math.exp(-Math.pow((ny + 0.18) * 14, 2));
                v.z += wing * 0.058;
            }

            const leftSocketDist = Math.hypot(nx - 0.31, (ny - 0.09) * 1.3);
            const rightSocketDist = Math.hypot(nx + 0.31, (ny - 0.08) * 1.3);
            if (leftSocketDist < 0.22) {
                v.z -= Math.cos((leftSocketDist / 0.22) * (Math.PI / 2)) * 0.075;
            }
            if (rightSocketDist < 0.22) {
                v.z -= Math.cos((rightSocketDist / 0.22) * (Math.PI / 2)) * 0.075;
            }

            const targetBrowY = nx >= 0 ? 0.29 + Math.sin(nx * 3.0) * 0.07 : 0.22;
            const browDistY = Math.abs(ny - targetBrowY);
            if (browDistY < 0.11 && Math.abs(nx) > 0.1 && Math.abs(nx) < 0.58) {
                const browRidge = Math.cos((browDistY / 0.11) * (Math.PI / 2));
                v.z += browRidge * 0.048;
            }

            if (Math.abs(nx) < 0.30 && Math.abs(ny + 0.43) < 0.09) {
                const lipMound = Math.exp(-Math.pow(nx * 4.2, 2)) * Math.exp(-Math.pow((ny + 0.43) * 14, 2));
                v.z += lipMound * 0.045;
            }
        }

        headBasePositions[i * 3] = v.x;
        headBasePositions[i * 3 + 1] = v.y;
        headBasePositions[i * 3 + 2] = v.z;

        vScare.copy(v);

        if (ny < -0.15) {
            const stretchFactor = Math.pow(Math.abs(ny + 0.15) / 0.85, 1.15);
            vScare.y -= stretchFactor * 0.19;

            const suckIn = Math.exp(-Math.pow((ny + 0.45) * 3.2, 2));
            vScare.x *= (1.0 - suckIn * 0.11);

            if (nz > 0.25 && Math.abs(nx) > 0.16 && Math.abs(nx) < 0.55 && ny > -0.68 && ny < -0.25) {
                const dimple = Math.exp(-Math.pow((Math.abs(nx) - 0.30) * 7.5, 2)) *
                               Math.exp(-Math.pow((ny + 0.45) * 6.5, 2));
                vScare.z -= dimple * 0.055;
                vScare.x -= Math.sign(nx) * dimple * 0.035;
            }

            if (nz > 0.35 && Math.abs(nx) < 0.25) {
                if (ny > -0.56 && ny < -0.36) {
                    const mouthOpen = Math.exp(-Math.pow(nx * 6.5, 2)) * Math.exp(-Math.pow((ny + 0.46) * 13, 2));
                    vScare.z -= mouthOpen * 0.045;
                }
                if (ny <= -0.58) {
                    const chinBunch = Math.exp(-Math.pow(nx * 5.0, 2)) * Math.exp(-Math.pow((ny + 0.76) * 6.5, 2));
                    vScare.z += chinBunch * 0.042;
                }
            }
        }

        if (nz > 0.3 && nx < -0.08 && nx > -0.55 && ny > -0.15 && ny < 0.12) {
            const squintCheek = Math.exp(-Math.pow((nx + 0.31) * 5.5, 2)) *
                                Math.exp(-Math.pow((ny - 0.0) * 8.0, 2));
            vScare.y += squintCheek * 0.045;
            vScare.z += squintCheek * 0.032;
        }

        headScarePositions[i * 3] = vScare.x;
        headScarePositions[i * 3 + 1] = vScare.y;
        headScarePositions[i * 3 + 2] = vScare.z;

        vRoar.copy(v);

        if (ny < -0.18) {
            const dropFactor = Math.pow(Math.abs(ny + 0.18) / 0.82, 1.12);
            vRoar.y -= dropFactor * 0.27;
            vRoar.z -= dropFactor * 0.04;
        }

        if (nz > 0.32 && Math.abs(nx) < 0.28 && ny > -0.68 && ny < -0.26) {
            const mouthX = Math.abs(nx) / 0.22;
            const mouthY = (ny + 0.47) / 0.18;
            const radialDist = Math.hypot(mouthX, mouthY);

            if (radialDist < 0.92) {
                const depth = Math.cos(radialDist * (Math.PI / 2));
                vRoar.z -= depth * 0.135;
            } else if (radialDist < 1.32) {
                const rim = Math.sin(((radialDist - 0.92) / 0.4) * Math.PI);
                vRoar.z += rim * 0.038;
            }
        }

        if (nz > 0.28 && Math.abs(nx) > 0.15 && Math.abs(nx) < 0.58 && ny > -0.45 && ny < 0.08) {
            const cheekBunch = Math.exp(-Math.pow((Math.abs(nx) - 0.34) * 6.0, 2)) *
                               Math.exp(-Math.pow((ny + 0.12) * 5.0, 2));
            vRoar.z += cheekBunch * 0.042;
            vRoar.y += cheekBunch * 0.035;
        }

        if (nz > 0.35 && Math.abs(nx) < 0.26 && ny > 0.08 && ny < 0.34) {
            const glabellaY = Math.exp(-Math.pow((ny - 0.20) * 10.0, 2));
            vRoar.y -= glabellaY * Math.exp(-Math.pow(nx * 6.0, 2)) * 0.045;
            const corrugator = Math.sin(Math.abs(nx) * 18.0) * glabellaY;
            vRoar.z += corrugator * 0.028;
        }

        headRoarPositions[i * 3] = vRoar.x;
        headRoarPositions[i * 3 + 1] = vRoar.y;
        headRoarPositions[i * 3 + 2] = vRoar.z;

        pos.setXYZ(i, v.x, v.y, v.z);
    }

    geo.computeVertexNormals();
    return geo;
}

function updateHeadMorphGeometry(scareAmount, roarAmount) {
    if (!headMesh || !headBasePositions || !headScarePositions || !headRoarPositions) return;
    const pos = headMesh.geometry.attributes.position;
    const mScare = THREE.MathUtils.clamp(scareAmount, 0, 1);
    const mRoar = THREE.MathUtils.clamp(roarAmount, 0, 1);

    for (let i = 0; i < pos.count; i++) {
        const idx = i * 3;
        const bx = headBasePositions[idx];
        const by = headBasePositions[idx + 1];
        const bz = headBasePositions[idx + 2];

        const x = bx + (headScarePositions[idx] - bx) * mScare + (headRoarPositions[idx] - bx) * mRoar;
        const y = by + (headScarePositions[idx + 1] - by) * mScare + (headRoarPositions[idx + 1] - by) * mRoar;
        const z = bz + (headScarePositions[idx + 2] - bz) * mScare + (headRoarPositions[idx + 2] - bz) * mRoar;
        pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
    headMesh.geometry.computeVertexNormals();
}

function buildChimeraMonster(scene, state) {
    monsterGroup = new THREE.Group();
    monsterGroup.position.copy(state.monsterPos);
    monsterGroup.scale.setScalar(1.35);
    scene.add(monsterGroup);

    const faceTexture = initDualFaceTextures();
    const skinMat = new THREE.MeshStandardMaterial({
        map: faceTexture,
        roughness: 0.48,
        metalness: 0.06
    });

    const neckPlainSkinMat = new THREE.MeshStandardMaterial({
        color: 0xc8a382,
        roughness: 0.58,
        metalness: 0.05
    });

    const hairMat = new THREE.MeshStandardMaterial({
        color: 0x111215,
        roughness: 0.82,
        metalness: 0.12
    });

    const blackShirtMat = new THREE.MeshStandardMaterial({
        color: 0x0a0b0e,
        roughness: 0.92,
        metalness: 0.05
    });

    const chimeraFleshMat = new THREE.MeshStandardMaterial({
        color: 0x161311,
        roughness: 0.45,
        metalness: 0.25
    });

    const boneMat = new THREE.MeshStandardMaterial({
        color: 0x8c8265,
        roughness: 0.6,
        metalness: 0.1
    });

    torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 2.05, 0);
    monsterGroup.add(torsoGroup);

    const shirtGeo = new THREE.CylinderGeometry(0.54, 0.44, 1.15, 24, 12);
    const sPos = shirtGeo.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
        const sx = sPos.getX(i);
        const sy = sPos.getY(i);
        const sz = sPos.getZ(i);
        const fold = Math.sin(sx * 9 + sy * 6) * 0.025;
        sPos.setXYZ(i, sx * 1.25 + fold, sy, sz * 0.78 + fold);
    }
    shirtGeo.computeVertexNormals();

    const shirtMesh = new THREE.Mesh(shirtGeo, blackShirtMat);
    shirtMesh.castShadow = true;
    torsoGroup.add(shirtMesh);
    addWhiteCutoutHull(shirtMesh, 0.055);

    neckJoint = new THREE.Group();
    neckJoint.position.set(0, 0.64, 0.06);
    torsoGroup.add(neckJoint);

    const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.38, 20), neckPlainSkinMat);
    neckMesh.position.y = 0.1;
    neckJoint.add(neckMesh);

    headGroup = new THREE.Group();
    headGroup.position.set(0, 0.44, 0.08);
    headGroup.scale.setScalar(state.headScaleMultiplier);
    neckJoint.add(headGroup);

    const headGeo = createSculptedHeadGeometry();
    headMesh = new THREE.Mesh(headGeo, skinMat);
    headMesh.castShadow = true;
    headGroup.add(headMesh);
    headHullMesh = addWhiteCutoutHull(headMesh, 0.048);

    const cavityGeo = new THREE.SphereGeometry(0.145, 20, 20);
    cavityGeo.scale(0.92, 1.32, 0.55);
    const cavityMat = new THREE.MeshBasicMaterial({ color: 0x140406 });
    mouthCavityMesh = new THREE.Mesh(cavityGeo, cavityMat);
    mouthCavityMesh.position.set(0.0, -0.42, 0.52);
    mouthCavityMesh.scale.setScalar(0.001);
    headGroup.add(mouthCavityMesh);

    tongueGroup = new THREE.Group();
    tongueGroup.position.set(0.0, -0.33, 0.56);
    tongueGroup.scale.set(0.01, 0.01, 0.01);
    headGroup.add(tongueGroup);

    const tongueGeo = new THREE.SphereGeometry(0.115, 28, 24);
    const tPos = tongueGeo.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
        let tx = tPos.getX(i);
        let ty = tPos.getY(i);
        let tz = tPos.getZ(i);

        tx *= 1.18;
        ty *= 0.62;
        tz *= 1.32;

        if (ty > 0 && tz > -0.02) {
            const groove = Math.exp(-Math.pow(tx * 18, 2)) * 0.022;
            ty -= groove;
        }
        if (tz > 0.04) {
            ty += (tz - 0.04) * 0.18;
        }
        tPos.setXYZ(i, tx, ty, tz);
    }
    tongueGeo.computeVertexNormals();

    const tongueMat = new THREE.MeshStandardMaterial({
        color: 0xe87a88,
        roughness: 0.24,
        metalness: 0.08
    });
    tongueMesh = new THREE.Mesh(tongueGeo, tongueMat);
    tongueMesh.rotation.x = 0.22;
    tongueGroup.add(tongueMesh);

    const lowerLipGeo = new THREE.TorusGeometry(0.095, 0.036, 14, 28, Math.PI);
    lowerLipGeo.rotateX(Math.PI * 0.62);
    lowerLipGeo.scale(1.22, 0.85, 0.9);
    const lowerLipMat = new THREE.MeshStandardMaterial({
        color: 0xd4727c,
        roughness: 0.32,
        metalness: 0.05
    });
    lowerLipRollMesh = new THREE.Mesh(lowerLipGeo, lowerLipMat);
    lowerLipRollMesh.position.set(0, -0.035, -0.01);
    tongueGroup.add(lowerLipRollMesh);

    const earGeo = new THREE.SphereGeometry(0.14, 16, 16);
    earGeo.scale(0.45, 1.35, 0.75);
    const leftEar = new THREE.Mesh(earGeo, neckPlainSkinMat);
    leftEar.position.set(0.62, -0.02, -0.04);
    leftEar.rotation.set(0, 0.25, 0.12);
    headGroup.add(leftEar);
    addWhiteCutoutHull(leftEar, 0.08);

    const rightEar = new THREE.Mesh(earGeo, neckPlainSkinMat);
    rightEar.position.set(-0.62, -0.02, -0.04);
    rightEar.rotation.set(0, -0.25, -0.12);
    headGroup.add(rightEar);
    addWhiteCutoutHull(rightEar, 0.08);

    const scleraMat = new THREE.MeshStandardMaterial({
        color: 0xf4eee6,
        roughness: 0.15,
        metalness: 0.05
    });
    const irisMat = new THREE.MeshBasicMaterial({ color: 0x170e0a });
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const lidMat = new THREE.MeshStandardMaterial({
        color: 0xa88263,
        roughness: 0.65
    });

    function createEyeAssembly(isViewerRight) {
        const eyeWrap = new THREE.Group();
        const xPos = isViewerRight ? 0.215 : -0.215;
        const yPos = isViewerRight ? 0.075 : 0.065;
        eyeWrap.position.set(xPos, yPos, 0.56);

        const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.095, 24, 24), scleraMat);
        eyeWrap.add(eyeball);

        const pupilGroup = new THREE.Group();
        const iris = new THREE.Mesh(new THREE.CircleGeometry(0.048, 24), irisMat);
        iris.position.z = 0.093;
        pupilGroup.add(iris);

        const glint = new THREE.Mesh(new THREE.CircleGeometry(0.013, 12), glintMat);
        glint.position.set(-0.015, 0.016, 0.095);
        pupilGroup.add(glint);

        eyeWrap.add(pupilGroup);

        const upperLidGeo = new THREE.SphereGeometry(0.104, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);
        const upperLid = new THREE.Mesh(upperLidGeo, lidMat);
        upperLid.scale.set(1.18, 1.0, 1.05);

        const lowerLidGeo = new THREE.SphereGeometry(0.103, 20, 16, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
        const lowerLid = new THREE.Mesh(lowerLidGeo, lidMat);
        lowerLid.scale.set(1.18, 1.0, 1.05);

        if (isViewerRight) {
            upperLid.rotation.x = -0.52;
            lowerLid.rotation.x = 0.42;
        } else {
            upperLid.rotation.x = -0.14;
            lowerLid.rotation.x = 0.12;
        }

        eyeWrap.add(upperLid);
        eyeWrap.add(lowerLid);

        return { eyeWrap, pupilGroup, upperLid, lowerLid };
    }

    const viewerRightEye = createEyeAssembly(true);
    leftEyeGroup = viewerRightEye.eyeWrap;
    leftPupilMesh = viewerRightEye.pupilGroup;
    leftUpperLid = viewerRightEye.upperLid;
    leftLowerLid = viewerRightEye.lowerLid;
    headGroup.add(leftEyeGroup);

    const viewerLeftEye = createEyeAssembly(false);
    rightEyeGroup = viewerLeftEye.eyeWrap;
    rightPupilMesh = viewerLeftEye.pupilGroup;
    rightUpperLid = viewerLeftEye.upperLid;
    rightLowerLid = viewerLeftEye.lowerLid;
    headGroup.add(rightEyeGroup);

    const squintCreaseGeo = new THREE.TorusGeometry(0.095, 0.012, 8, 24, Math.PI * 0.75);
    squintCreaseGeo.rotateZ(Math.PI * 0.12);
    const squintCreaseMat = new THREE.MeshBasicMaterial({ color: 0x1a0d08 });
    rightSquintCreaseMesh = new THREE.Mesh(squintCreaseGeo, squintCreaseMat);
    rightSquintCreaseMesh.position.set(-0.215, 0.055, 0.655);
    rightSquintCreaseMesh.scale.setScalar(0.001);
    headGroup.add(rightSquintCreaseMesh);

    const leftSquintGeo = new THREE.TorusGeometry(0.095, 0.012, 8, 24, Math.PI * 0.75);
    leftSquintGeo.rotateZ(Math.PI * 0.12);
    leftSquintCreaseMesh = new THREE.Mesh(leftSquintGeo, squintCreaseMat);
    leftSquintCreaseMesh.position.set(0.215, 0.055, 0.655);
    leftSquintCreaseMesh.scale.setScalar(0.001);
    headGroup.add(leftSquintCreaseMesh);

    const browGeo = new THREE.CylinderGeometry(0.022, 0.032, 0.25, 12);
    browGeo.rotateZ(Math.PI / 2);

    leftBrowMesh = new THREE.Mesh(browGeo, hairMat);
    leftBrowMesh.position.set(0.22, 0.26, 0.62);
    leftBrowMesh.rotation.set(0.15, -0.22, -0.22);
    headGroup.add(leftBrowMesh);

    rightBrowMesh = new THREE.Mesh(browGeo, hairMat);
    rightBrowMesh.position.set(-0.21, 0.175, 0.63);
    rightBrowMesh.rotation.set(0.1, 0.22, 0.08);
    headGroup.add(rightBrowMesh);

    const hairGroup = new THREE.Group();
    headGroup.add(hairGroup);

    const hairCapGeo = new THREE.SphereGeometry(0.71, 32, 32);
    const hPos = hairCapGeo.attributes.position;
    for (let i = 0; i < hPos.count; i++) {
        let x = hPos.getX(i);
        let y = hPos.getY(i);
        let z = hPos.getZ(i);

        if (z > 0.12 && y < 0.42) {
            z = 0.05;
        }
        if (y < -0.25 && z > -0.15) {
            y = -0.25;
        }
        if (y > 0.2) {
            y *= 1.42;
            x *= 1.08;
            z += 0.08;
        }
        const tuft = Math.sin(x * 14 + z * 10) * 0.025;
        y += tuft;

        hPos.setXYZ(i, x, y, z);
    }
    hairCapGeo.computeVertexNormals();
    const hairCapMesh = new THREE.Mesh(hairCapGeo, hairMat);
    hairCapMesh.position.set(0, 0.12, -0.05);
    hairGroup.add(hairCapMesh);
    addWhiteCutoutHull(hairCapMesh, 0.065);

    const puffSpecs = [
        { pos: [-0.14, 0.82, 0.24], scale: [0.46, 0.34, 0.44], rot: [-0.25, 0.15, 0.18] },
        { pos: [ 0.16, 0.78, 0.20], scale: [0.44, 0.30, 0.42], rot: [-0.20, -0.15, -0.15] },
        { pos: [ 0.0,  0.86, 0.05], scale: [0.55, 0.35, 0.48], rot: [-0.1, 0, 0.08] },
        { pos: [-0.45, 0.48, 0.12], scale: [0.24, 0.38, 0.32], rot: [0, 0, 0.22] },
        { pos: [ 0.46, 0.46, 0.10], scale: [0.24, 0.36, 0.32], rot: [0, 0, -0.22] }
    ];

    const puffGeo = new THREE.SphereGeometry(1, 20, 20);
    puffSpecs.forEach(spec => {
        const puff = new THREE.Mesh(puffGeo, hairMat);
        puff.position.set(...spec.pos);
        puff.scale.set(...spec.scale);
        puff.rotation.set(...spec.rot);
        hairGroup.add(puff);
        addWhiteCutoutHull(puff, 0.08);
    });

    foreheadBangsGroup = new THREE.Group();
    foreheadBangsGroup.position.set(0, 0.56, 0.44);
    hairGroup.add(foreheadBangsGroup);

    const bangSpecs = [
        { pos: [-0.22, 0.04, 0.02], scale: [0.18, 0.22, 0.14], rot: [0.35, 0.15, 0.28] },
        { pos: [-0.06, 0.02, 0.06], scale: [0.19, 0.24, 0.15], rot: [0.42, 0.05, 0.18] },
        { pos: [ 0.12, 0.05, 0.05], scale: [0.18, 0.21, 0.14], rot: [0.38, -0.1, 0.12] },
        { pos: [ 0.28, 0.08, -0.02], scale: [0.16, 0.19, 0.13], rot: [0.32, -0.2, -0.15] }
    ];
    bangSpecs.forEach(bSpec => {
        const bang = new THREE.Mesh(puffGeo, hairMat);
        bang.position.set(...bSpec.pos);
        bang.scale.set(...bSpec.scale);
        bang.rotation.set(...bSpec.rot);
        foreheadBangsGroup.add(bang);
    });

    const abdomenGroup = new THREE.Group();
    abdomenGroup.position.set(0, -0.65, -0.08);
    torsoGroup.add(abdomenGroup);

    for (let i = 0; i < 7; i++) {
        const segGroup = new THREE.Group();
        segGroup.position.set(0, -i * 0.19, -Math.sin(i * 0.4) * 0.12);

        const vertebra = new THREE.Mesh(new THREE.CylinderGeometry(0.14 - i * 0.01, 0.12 - i * 0.01, 0.2, 12), chimeraFleshMat);
        segGroup.add(vertebra);

        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.28, 8), boneMat);
        spike.rotation.x = -Math.PI / 2 - 0.3;
        spike.position.set(0, 0, -0.18);
        segGroup.add(spike);

        if (i < 4) {
            [-1, 1].forEach(side => {
                const rib = new THREE.Mesh(new THREE.TorusGeometry(0.32 - i * 0.04, 0.026, 8, 20, Math.PI * 0.75), boneMat);
                rib.rotation.x = Math.PI / 2 + 0.25;
                rib.rotation.z = side > 0 ? -0.4 : Math.PI + 0.4;
                rib.position.set(side * 0.08, 0, 0.05);
                segGroup.add(rib);
            });
        }

        abdomenGroup.add(segGroup);
        spineSegments.push(segGroup);
    }

    const secEyeMat = new THREE.MeshBasicMaterial({ color: 0xff3300 });
    const secEyeCoords = [
        [-0.22, 0.45, 0.36],
        [ 0.26, 0.38, 0.35],
        [-0.35, 0.12, 0.38],
        [ 0.32, 0.05, 0.38]
    ];
    secEyeCoords.forEach(pos => {
        const sEye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 12), secEyeMat);
        sEye.position.set(...pos);
        sEye.scale.set(1, 0.05, 1);
        torsoGroup.add(sEye);
        secondaryEyes.push(sEye);
    });

    const limbConfigs = [
        { side: -1, index: 0, shoulderY: 0.35, reachX: -2.2, reachY: 2.5, reachZ: 0.45 },
        { side: -1, index: 1, shoulderY: -0.1, reachX: -2.1, reachY: 0.0, reachZ: 0.85 },
        { side: -1, index: 2, shoulderY: -0.45, reachX: -1.8, reachY: 0.0, reachZ: -0.65 },
        { side:  1, index: 0, shoulderY: 0.35, reachX:  2.2, reachY: 2.5, reachZ: 0.45 },
        { side:  1, index: 1, shoulderY: -0.1, reachX:  2.1, reachY: 0.0, reachZ: 0.85 },
        { side:  1, index: 2, shoulderY: -0.45, reachX:  1.8, reachY: 0.0, reachZ: -0.65 }
    ];

    limbConfigs.forEach((cfg, idx) => {
        const shoulderPivot = new THREE.Group();
        shoulderPivot.position.set(cfg.side * 0.48, cfg.shoulderY, 0);
        torsoGroup.add(shoulderPivot);

        const upperLen = 1.45;
        const upperGeo = new THREE.CylinderGeometry(0.075, 0.052, upperLen, 10);
        upperGeo.translate(0, -upperLen / 2, 0);
        const upperLimb = new THREE.Mesh(upperGeo, chimeraFleshMat);
        upperLimb.castShadow = true;
        shoulderPivot.add(upperLimb);

        const elbowJoint = new THREE.Group();
        elbowJoint.position.set(0, -upperLen, 0);
        upperLimb.add(elbowJoint);

        const elbowSpike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.25, 8), boneMat);
        elbowSpike.position.set(0, 0.1, 0);
        elbowSpike.rotation.z = cfg.side * -0.6;
        elbowJoint.add(elbowSpike);

        const lowerLen = 1.75;
        const lowerGeo = new THREE.CylinderGeometry(0.05, 0.018, lowerLen, 10);
        lowerGeo.translate(0, -lowerLen / 2, 0);
        const lowerLimb = new THREE.Mesh(lowerGeo, chimeraFleshMat);
        lowerLimb.castShadow = true;
        elbowJoint.add(lowerLimb);

        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.32, 6), boneMat);
        claw.position.set(0, -lowerLen - 0.1, 0);
        claw.rotation.x = Math.PI;
        lowerLimb.add(claw);

        spiderLimbs.push({
            cfg,
            shoulderPivot,
            upperLimb,
            elbowJoint,
            lowerLimb,
            phase: idx * 1.15
        });
    });

    for (let t = 0; t < 8; t++) {
        const tendrilGroup = new THREE.Group();
        const angle = (t / 8) * Math.PI * 2;
        tendrilGroup.position.set(Math.cos(angle) * 0.35, -0.55, Math.sin(angle) * 0.25);
        torsoGroup.add(tendrilGroup);

        const segs = [];
        let parentNode = tendrilGroup;
        for (let s = 0; s < 5; s++) {
            const segMesh = new THREE.Mesh(
                new THREE.CylinderGeometry(0.028 - s * 0.004, 0.022 - s * 0.004, 0.26, 8),
                chimeraFleshMat
            );
            segMesh.position.y = -0.13;
            const pivot = new THREE.Group();
            pivot.position.y = s === 0 ? 0 : -0.25;
            pivot.add(segMesh);
            parentNode.add(pivot);
            parentNode = pivot;
            segs.push(pivot);
        }
        tendrils.push({ segs, seed: t * 0.9 });
    }

    return monsterGroup;
}

function animateChimeraMonster(state, dt, walkSpeed, walkAmplitude, targetScareMorph, targetRoarMorph) {
    if (!monsterGroup) return;
    const t = state.time;

    monsterGroup.position.copy(state.monsterPos);
    monsterGroup.rotation.y = state.monsterYaw;

    state.scareMorph = THREE.MathUtils.lerp(state.scareMorph, targetScareMorph, dt * 10.0);
    state.roarMorph = THREE.MathUtils.lerp(state.roarMorph, targetRoarMorph, dt * 10.0);
    const scare = state.scareMorph;
    const roar = state.roarMorph;

    updateHeadMorphGeometry(scare, roar);
    updateBlendedFaceTexture(scare, roar);

    if (mouthCavityMesh) {
        mouthCavityMesh.scale.setScalar(Math.max(0.001, roar * 1.05));
        mouthCavityMesh.position.y = -0.36 - roar * 0.11;
    }
    if (tongueGroup) {
        const activeTongue = Math.max(scare, roar * 0.95);
        const tongueScaleX = THREE.MathUtils.lerp(0.001, 1.08 + roar * 0.14, activeTongue);
        const tongueScaleY = THREE.MathUtils.lerp(0.001, 1.08 + roar * 0.35, activeTongue);
        const tongueScaleZ = THREE.MathUtils.lerp(0.001, 1.08 - roar * 0.28, activeTongue);
        tongueGroup.scale.set(tongueScaleX, tongueScaleY, tongueScaleZ);
        tongueGroup.position.y = -0.33 - scare * 0.105 - roar * 0.185;
        tongueGroup.position.z = 0.54 + scare * 0.095 + roar * 0.025 + Math.sin(t * 22) * 0.008 * (scare + roar);
        tongueMesh.rotation.x = 0.22 + roar * 0.42;
    }

    if (foreheadBangsGroup) {
        const bangDrop = Math.max(scare, roar * 0.9);
        foreheadBangsGroup.position.y = 0.56 - bangDrop * 0.085;
        foreheadBangsGroup.position.z = 0.44 + bangDrop * 0.11;
        foreheadBangsGroup.rotation.x = bangDrop * 0.25;
    }

    const arch = state.browArchMultiplier;
    leftBrowMesh.position.y = (0.22 + 0.045 * arch + scare * 0.018) * (1 - roar) + (0.175) * roar;
    leftBrowMesh.position.x = 0.22 - roar * 0.035;
    leftBrowMesh.rotation.z = (-0.16 * arch - scare * 0.06) * (1 - roar) + (0.26) * roar;

    const rightEyeOpenLid = THREE.MathUtils.lerp(-0.38 * arch, -0.16, scare);
    leftUpperLid.rotation.x = THREE.MathUtils.lerp(rightEyeOpenLid, 0.11, roar);
    if (leftLowerLid) {
        const rightEyeLower = THREE.MathUtils.lerp(0.42, 0.26, scare);
        leftLowerLid.rotation.x = THREE.MathUtils.lerp(rightEyeLower, -0.11, roar);
    }

    const leftSquintAmount = Math.min(1.0, scare + roar);
    rightBrowMesh.position.y = 0.185 - leftSquintAmount * 0.022;
    rightBrowMesh.position.x = -0.21 + roar * 0.035;
    rightBrowMesh.rotation.z = (0.08 + scare * 0.12) * (1 - roar) + (-0.26) * roar;
    rightUpperLid.rotation.x = THREE.MathUtils.lerp(-0.18, 0.12, leftSquintAmount);
    rightLowerLid.rotation.x = THREE.MathUtils.lerp(0.16, -0.12, leftSquintAmount);

    if (rightSquintCreaseMesh) rightSquintCreaseMesh.scale.setScalar(Math.max(0.001, leftSquintAmount));
    if (leftSquintCreaseMesh) leftSquintCreaseMesh.scale.setScalar(Math.max(0.001, roar));

    const secEyeOpen = Math.max(0.05, scare * 0.9, roar);
    secondaryEyes.forEach((sEye, idx) => {
        sEye.scale.y = secEyeOpen * (0.85 + Math.sin(t * 9 + idx) * 0.2);
    });

    const isCloseScare = state.gameStatus === 'scare';
    if (isCloseScare) {
        torsoGroup.position.y = 2.05;
        torsoGroup.rotation.z = Math.sin(t * 36) * 0.04;
        headGroup.rotation.x = state.scareHeadPitch || 0.0;
        headGroup.rotation.z = Math.cos(t * 28) * 0.06;
    } else {
        torsoGroup.position.y = THREE.MathUtils.lerp(
            torsoGroup.position.y,
            2.05 + Math.sin(t * walkSpeed) * 0.06,
            0.18
        );
        torsoGroup.rotation.z = Math.cos(t * walkSpeed * 0.5) * 0.05;
        headGroup.rotation.x = THREE.MathUtils.lerp(headGroup.rotation.x, 0.08, 0.15);
        headGroup.rotation.z = THREE.MathUtils.lerp(headGroup.rotation.z, 0.0, 0.15);
    }

    spineSegments.forEach((seg, i) => {
        seg.rotation.z = Math.sin(t * 3.0 + i * 0.6) * 0.12;
        seg.rotation.x = Math.cos(t * 2.2 + i * 0.5) * 0.08;
    });

    spiderLimbs.forEach(limb => {
        const { cfg, shoulderPivot, elbowJoint } = limb;
        const cycle = t * walkSpeed + limb.phase;
        const stepLift = Math.max(0, Math.sin(cycle)) * walkAmplitude;
        const strideSwing = Math.cos(cycle) * walkAmplitude * 1.25;

        if (cfg.index === 0) {
            shoulderPivot.rotation.z = cfg.side * (1.05 + Math.sin(cycle * 0.7) * 0.14);
            shoulderPivot.rotation.y = cfg.side * (-0.35 + strideSwing * 0.6);
            elbowJoint.rotation.z = cfg.side * (-1.35 + Math.cos(cycle) * 0.22);
        } else {
            shoulderPivot.rotation.z = cfg.side * (0.82 - stepLift * 0.45);
            shoulderPivot.rotation.x = (cfg.index === 1 ? 0.35 : -0.32) + strideSwing;
            elbowJoint.rotation.z = cfg.side * (-1.45 - stepLift * 0.6);
        }
    });

    tendrils.forEach(td => {
        td.segs.forEach((seg, sIdx) => {
            seg.rotation.z = Math.sin(t * 4.5 + td.seed + sIdx * 0.7) * 0.24;
            seg.rotation.x = Math.cos(t * 3.8 + td.seed + sIdx * 0.5) * 0.22;
        });
    });
}

function setCutoutAuraVisibility(visible) {
    cutoutHullMaterials.forEach(mat => {
        mat.visible = visible;
    });
}

window.buildChimeraMonster = buildChimeraMonster;
window.animateChimeraMonster = animateChimeraMonster;
window.setCutoutAuraVisibility = setCutoutAuraVisibility;
