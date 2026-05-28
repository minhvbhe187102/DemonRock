/*:
 * @plugindesc Enemy HP + Time Gauge (SAFE VERSION)
 */

(() => {

// ==============================
// 🔥 SETUP WHEN BATTLER IS READY
// ==============================

const _Sprite_Enemy_setBattler = Sprite_Enemy.prototype.setBattler;
Sprite_Enemy.prototype.setBattler = function(battler) {
    _Sprite_Enemy_setBattler.call(this, battler);

    if (!battler) return;

    // Prevent duplicate gauges
    if (this._hpGauge) return;

    // HP Gauge
    this._hpGauge = new Sprite_Gauge();
    this._hpGauge.setup(battler, "hp");

    // Time Gauge (ATB / TPB)
    this._timeGauge = new Sprite_Gauge();
    this._timeGauge.setup(battler, "time");

    this.addChild(this._hpGauge);
    this.addChild(this._timeGauge);
};

// ==============================
// 🔄 UPDATE POSITION
// ==============================

const _Sprite_Enemy_update = Sprite_Enemy.prototype.update;
Sprite_Enemy.prototype.update = function() {
    _Sprite_Enemy_update.call(this);

    if (!this._battler || !this._hpGauge) return;

    const offsetY = -this.height - 10;

    this._hpGauge.x = -40;
    this._hpGauge.y = offsetY;

    this._timeGauge.x = -40;
    this._timeGauge.y = offsetY + 12;
};

// ==============================
// 🎨 SMALLER ENEMY GAUGE
// ==============================

const _Sprite_Gauge_bitmapWidth = Sprite_Gauge.prototype.bitmapWidth;
Sprite_Gauge.prototype.bitmapWidth = function() {

    if (this._battler && this._battler.isEnemy()) {
        return 80; // same for HP + time
    }

    return _Sprite_Gauge_bitmapWidth.call(this);
};
const _Sprite_Gauge_drawLabel = Sprite_Gauge.prototype.drawLabel;
Sprite_Gauge.prototype.drawLabel = function() {

    // ❌ Hide HP label for enemies
    if (this._battler && this._battler.isEnemy() && this._statusType === "hp") {
        return;
    }

    _Sprite_Gauge_drawLabel.call(this);
};
Sprite_Gauge.prototype.labelWidth = function() {

    // 🔥 Remove label space for enemy HP
    if (this._battler && this._battler.isEnemy()) {
        return 0;
    }

    return 40; // default
};
Sprite_Gauge.prototype.valueWidth = function() {

    if (this._battler && this._battler.isEnemy()) {
        return 0;
    }

    return 64; // default
};
Sprite_Gauge.prototype.gaugeX = function() {

    if (this._battler && this._battler.isEnemy()) {
        return 0; // start at full left
    }

    return 30;
};

})();