/*:
 * @plugindesc Burning Rage System (MZ Version)
 */

(() => {

// ==============================
// 🔥 INIT
// ==============================

const _Game_Battler_initMembers = Game_Battler.prototype.initMembers;
Game_Battler.prototype.initMembers = function() {
    _Game_Battler_initMembers.call(this);
    this._burningRage = 0;
};

Game_Battler.prototype.burningRage = function() {
    return this._burningRage || 0;
};

Game_Battler.prototype.gainBurningRage = function(value) {
    const max = this.mhp;
    this._burningRage = Math.max(0, Math.min(this.burningRage() + value, max));
};

Game_Battler.prototype.setBurningRage = function(value) {
    const max = this.mhp;
    this._burningRage = Math.max(0, Math.min(value, max));
};

// ==============================
// 🔥 DAMAGE LOGIC (FIXED FOR MZ)
// ==============================

const _Game_Action_executeHpDamage = Game_Action.prototype.executeHpDamage;
Game_Action.prototype.executeHpDamage = function(target, value) {

    if (value > 0 && target.isActor() && target.currentClass().meta.UseBurningRage) {

        let hp = target.hp;
        let br = target.burningRage();

        // 🔥 LETHAL BUT BR SAVES
        if (value >= hp) {

            let overflow = value - (hp - 1);

            if (br >= overflow) {

                // reduce BR
                target.setBurningRage(br - overflow);
		
                // apply damage to 1 HP
                _Game_Action_executeHpDamage.call(this, target, hp - 1);
		target._result.hpDamage = value;
                // gain BR from damage taken
                target.gainBurningRage(hp - 1);

                return;
            }
        }

        // 🔥 NORMAL DAMAGE
        _Game_Action_executeHpDamage.call(this, target, value);

        target.gainBurningRage(Math.min(value, hp));

    } else {
        _Game_Action_executeHpDamage.call(this, target, value);
    }
};

// ==============================
// 🎨 HP + BR BAR (MZ - REAL FIX)
// ==============================

const _Sprite_Gauge_drawGaugeRect = Sprite_Gauge.prototype.drawGaugeRect;

Sprite_Gauge.prototype.drawGaugeRect = function(x, y, width, height) {

    if (this._statusType === "hp" && this._battler && this._battler.isActor() &&
        this._battler.currentClass().meta.UseBurningRage) {

        const actor = this._battler;
        const hp = actor.hp;
        const mhp = actor.mhp;
        const br = actor.burningRage();
        const total = hp + br;

        const hpRate = hp / mhp;
        const hpWidth = Math.floor(width * hpRate);

        // background
        this.bitmap.fillRect(x, y, width, height, "#222222");

        // HP
        this.bitmap.fillRect(x, y, hpWidth, height, "#00ff66");

        // BR
        if (total <= mhp) {
            const brWidth = Math.floor(width * (br / mhp));
            this.bitmap.fillRect(x + hpWidth, y, brWidth, height, "#8b0000");
        } else {
            const visibleBR = Math.min(br, mhp);
            const brWidth = Math.floor(width * (visibleBR / mhp));
            const startX = x + width - brWidth;

            this.bitmap.fillRect(startX, y, brWidth, height, "#8b0000");
        }

    } else {
        _Sprite_Gauge_drawGaugeRect.call(this, x, y, width, height);
    }
};


// ==============================
// 🔥 SKILL BR LOGIC (ALWAYS APPLY)
// ==============================

const _Game_Battler_useItem = Game_Battler.prototype.useItem;
Game_Battler.prototype.useItem = function(item) {

    if (this.isActor() && this.currentClass() &&
        this.currentClass().meta.UseBurningRage && item) {

        if (item.meta.GainBR) {
            this.gainBurningRage(Number(item.meta.GainBR));
        }

        if (item.meta.CostBR) {
            let cost = Number(item.meta.CostBR);
            this.setBurningRage(this.burningRage() - cost);
        }
    }

    _Game_Battler_useItem.call(this, item);
};

// ==============================
// 🔥 REQUIRE BURNING RAGE TO USE SKILL
// ==============================

const _Game_BattlerBase_canUse = Game_BattlerBase.prototype.canUse;
Game_BattlerBase.prototype.canUse = function(item) {

    // Run default checks first
    if (!_Game_BattlerBase_canUse.call(this, item)) {
        return false;
    }

    // Only check skills/items with metadata
    if (item && item.meta && item.meta.RequireBurningRage) {

        let required = Number(item.meta.RequireBurningRage || 0);

        // If not enough BR → cannot use
        if (this.burningRage && this.burningRage() < required) {
            return false;
        }
    }

    return true;
};


// ==============================
// 🔥 RAGE SKILLS SYSTEM
// ==============================

const _Game_Action_apply = Game_Action.prototype.apply;
Game_Action.prototype.apply = function(target) {

    const item = this.item();
    const user = this.subject();

    // Only for actors using Burning Rage
    if (user.isActor() && user.currentClass().meta.UseBurningRage && item) {

        const name = item.name;

        // ==========================
        // 🔴 RAGE HEAL
        // ==========================
        if (name === "Rage Heal") {

            let br = user.burningRage();
            let consume = Math.floor(br * 0.5);

            // consume BR
            user.setBurningRage(br - consume);

            // heal = 50% of consumed
            let heal = Math.floor(consume * 0.5);

            user.gainHp(heal);

            // show heal popup
            user.startDamagePopup();
            user._result.hpDamage = -heal;

            return; // stop normal processing
        }

        // ==========================
        // 🔥 RAGE BURST
        // ==========================
        if (name === "Rage Burst") {

            let br = user.burningRage();
            let consume = Math.floor(br * 0.5);

            // consume BR
            user.setBurningRage(br - consume);

            // damage formula
            let atk = user.atk;
            let def = target.def;

            let dmg = Math.max(0, atk * 2 - def * 2 + consume);

            // apply damage
            target.gainHp(-dmg);

            // show damage popup
            target.startDamagePopup();
            target._result.hpDamage = dmg;

            return; // stop normal processing
        }
    }

    _Game_Action_apply.call(this, target);
};




})();