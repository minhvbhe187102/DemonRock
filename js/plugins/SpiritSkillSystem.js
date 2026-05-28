/*:
 * @target MZ
 * @plugindesc Spirit System with Predictive Chaining, Pass Filter, and Live TP Tracking Header.
 * @author Gemini
 *
 * @param SpiritSkillTypeId
 * @text Spirit Skill Type ID
 * @desc The ID of the skill type for Spirit skills.
 * @type number
 * @default 4
 *
 * @help
 * SpiritSkill.js
 * 
 * Supported Skill Notebox Tags:
 *   <Spirit>   - Marks the skill as a Spirit action.
 *   <NotCast>  - Allows players to "Pass" the phase without turn rewinds.
 *   <Continue> - Allows players to combo-chain another Spirit action instantly
 *                if post-cast TP pools permit.
 */

var SpiritSkillPlugin = SpiritSkillPlugin || {};

(() => {
    const pluginName = "SpiritSkill";
    const parameters = PluginManager.parameters(pluginName);
    SpiritSkillPlugin.SkillTypeId = Number(parameters['SpiritSkillTypeId'] || 4);

    // ======================================================================
    // Game_Actor (Chaining & Tracking Engine)
    // ======================================================================
    
    // Calculates exact remaining TP dynamically based on active UI context
    Game_Actor.prototype.spiritRemainingTp = function(evaluatingNextChain = false) {
        let queuedTpCost = 0;
        
        this._actions.forEach((action, index) => {
            if (this._isSpiritPhase && !evaluatingNextChain && index === this._actionInputIndex) {
                return;
            }
            if (action && action.isSkill()) {
                const skill = action.item();
                if (skill) {
                    queuedTpCost += this.skillTpCost(skill);
                }
            }
        });

        return Math.max(0, this.tp - queuedTpCost);
    };

    // Tracks total cumulative TP spent on all currently confirmed actions in the queue
    Game_Actor.prototype.spiritUsedTp = function() {
        let queuedTpCost = 0;
        this._actions.forEach(action => {
            if (action && action.isSkill()) {
                const skill = action.item();
                if (skill) {
                    queuedTpCost += this.skillTpCost(skill);
                }
            }
        });
        return queuedTpCost;
    };

    Game_Actor.prototype.hasUsableSpiritSkills = function(evaluatingNextChain = false) {
        const remainingTp = this.spiritRemainingTp(evaluatingNextChain);
        
        return this.skills().some(skill => {
            if (!skill) return false;
            
            const isSpirit = skill.stypeId === SpiritSkillPlugin.SkillTypeId || (skill.meta && skill.meta.Spirit);
            if (!isSpirit) return false;
            if (skill.meta && skill.meta.NotCast) return false;

            const canAffordPostAction = remainingTp >= this.skillTpCost(skill);
            return this.canUse(skill) && canAffordPostAction;
        });
    };

    const _Game_Actor_selectNextCommand = Game_Actor.prototype.selectNextCommand;
    Game_Actor.prototype.selectNextCommand = function() {
        if (this._actionInputIndex === this._actions.length - 1 && !this._isSpiritPhase) {
            if (this.hasUsableSpiritSkills(false)) {
                this._isSpiritPhase = true;
                this._actions.push(new Game_Action(this)); 
            }
        } 
        else if (this._isSpiritPhase) {
            const currentAction = this._actions[this._actionInputIndex];
            if (currentAction && currentAction.isSkill()) {
                const skill = currentAction.item();
                if (skill && skill.meta && skill.meta.Continue) {
                    if (this.hasUsableSpiritSkills(true)) {
                        this._actions.push(new Game_Action(this));
                    }
                }
            }
        }
        
        return _Game_Actor_selectNextCommand.call(this);
    };

    const _Game_Actor_clearActions = Game_Actor.prototype.clearActions;
    Game_Actor.prototype.clearActions = function() {
        this._isSpiritPhase = false;
        _Game_Actor_clearActions.call(this);
    };

    // ======================================================================
    // Window_SpiritSkill (Layout Header Adjustments & Real-Time Counter)
    // ======================================================================
    
    function Window_SpiritSkill() {
        this.initialize(...arguments);
    }
    Window_SpiritSkill.prototype = Object.create(Window_BattleSkill.prototype);
    Window_SpiritSkill.prototype.constructor = Window_SpiritSkill;

    Window_SpiritSkill.prototype.includes = function(item) {
        if (!item) return false;
        return item.stypeId === SpiritSkillPlugin.SkillTypeId || (item.meta && item.meta.Spirit);
    };

    Window_SpiritSkill.prototype.isEnabled = function(item) {
        const actor = this._actor;
        if (!actor || !actor.canUse(item)) return false;
        
        const remainingTp = actor.spiritRemainingTp(false);
        return remainingTp >= actor.skillTpCost(item);
    };

    // NEW: Shifts select items down exactly 1 row to safely fit the header
    Window_SpiritSkill.prototype.itemRect = function(index) {
        const rect = Window_BattleSkill.prototype.itemRect.call(this, index);
        rect.y += this.lineHeight();
        return rect;
    };

    // NEW: Expands canvas layout so bottom elements aren't cut off by the shift
    Window_SpiritSkill.prototype.overallHeight = function() {
        return Window_BattleSkill.prototype.overallHeight.call(this) + this.lineHeight();
    };

    // NEW: Refreshes and draws the real-time TP readout status
    const _Window_SpiritSkill_refresh = Window_SpiritSkill.prototype.refresh;
    Window_SpiritSkill.prototype.refresh = function() {
        _Window_SpiritSkill_refresh.call(this);
        this.drawSpiritTpStatus();
    };

    Window_SpiritSkill.prototype.drawSpiritTpStatus = function() {
        const actor = this._actor;
        if (!actor) return;

        const padding = 12;
        const yPosition = 0;
        
        // Formulates: [Current Total Queue Cost] / [Actor True Current TP Pool]
        const usedTp = actor.spiritUsedTp();
        const availableTp = Math.floor(actor.tp);
        const valueText = `${usedTp}/${availableTp}`;
        const labelText = "Turn TP Budget: ";

        // Use a slightly smaller font size for a clean look
        this.contents.fontSize = $gameSystem.mainFontSize() - 4;

        const valueWidth = this.textWidth(valueText);
        const totalWidth = this.contents.width - padding;

        // Draw numbers (White/Normal text color)
        this.resetTextColor();
        this.drawText(valueText, 0, yPosition, totalWidth, "right");

        // Draw descriptive text (System/Menu theme label color)
        this.changeTextColor(this.systemColor());
        this.drawText(labelText, 0, yPosition, totalWidth - valueWidth, "right");
        
        // Safely restore font size for the normal skill items
        this.resetTextColor();
        this.contents.fontSize = $gameSystem.mainFontSize();
    };

    // ======================================================================
    // Scene_Battle
    // ======================================================================

    const _Scene_Battle_createAllWindows = Scene_Battle.prototype.createAllWindows;
    Scene_Battle.prototype.createAllWindows = function() {
        _Scene_Battle_createAllWindows.call(this);
        const rect = this.skillWindowRect();
        this._spiritSkillWindow = new Window_SpiritSkill(rect);
        this._spiritSkillWindow.setHelpWindow(this._helpWindow);
        this._spiritSkillWindow.setHandler("ok", this.onSpiritSkillOk.bind(this));
        this._spiritSkillWindow.setHandler("cancel", this.onSpiritSkillCancel.bind(this));
        this.addWindow(this._spiritSkillWindow);
    };

    const _Scene_Battle_isAnyInputWindowActive = Scene_Battle.prototype.isAnyInputWindowActive;
    Scene_Battle.prototype.isAnyInputWindowActive = function() {
        const isCustomActive = this._spiritSkillWindow && this._spiritSkillWindow.active;
        return _Scene_Battle_isAnyInputWindowActive.call(this) || isCustomActive;
    };

    const _Scene_Battle_changeInputWindow = Scene_Battle.prototype.changeInputWindow;
    Scene_Battle.prototype.changeInputWindow = function() {
        const actor = BattleManager.actor();
        if (actor && actor._isSpiritPhase && actor._actionInputIndex === actor._actions.length - 1) {
            this._actorCommandWindow.close();
            this._skillWindow.hide();
            this._itemWindow.hide();
            
            this._spiritSkillWindow.setActor(actor);
            this._spiritSkillWindow.refresh();
            this._spiritSkillWindow.show();
            this._spiritSkillWindow.activate();
        } else {
            _Scene_Battle_changeInputWindow.call(this);
        }
    };

    Scene_Battle.prototype.onSpiritSkillOk = function() {
        const skill = this._spiritSkillWindow.item();
        const actor = BattleManager.actor();
        const action = actor.inputtingAction();
        
        action.setSkill(skill.id);
        actor.setLastBattleSkill(skill);
        this._spiritSkillWindow.hide();
        
        if (action.needsSelection()) {
            this.selectSpiritTarget();
        } else {
            this.selectNextCommand();
        }
    };

    Scene_Battle.prototype.selectSpiritTarget = function() {
        if (BattleManager.inputtingAction().isForOpponent()) {
            this.startEnemySelection();
        } else {
            this.startActorSelection();
        }
    };

    Scene_Battle.prototype.onSpiritSkillCancel = function() {
        this._spiritSkillWindow.hide();
        const actor = BattleManager.actor();
        
        actor.clearActions();
        actor.makeActions(); 
        
        this._helpWindow.hide();
        this.startActorCommandSelection();
    };

    const _Scene_Battle_onEnemyOk = Scene_Battle.prototype.onEnemyOk;
    Scene_Battle.prototype.onEnemyOk = function() {
        const actor = BattleManager.actor();
        if (actor && actor._isSpiritPhase) this._spiritSkillWindow.hide();
        _Scene_Battle_onEnemyOk.call(this);
    };

    const _Scene_Battle_onActorOk = Scene_Battle.prototype.onActorOk;
    Scene_Battle.prototype.onActorOk = function() {
        const actor = BattleManager.actor();
        if (actor && actor._isSpiritPhase) this._spiritSkillWindow.hide();
        _Scene_Battle_onActorOk.call(this);
    };

    const _Scene_Battle_onEnemyCancel = Scene_Battle.prototype.onEnemyCancel;
    Scene_Battle.prototype.onEnemyCancel = function() {
        const actor = BattleManager.actor();
        if (actor && actor._isSpiritPhase) {
            this._enemyWindow.hide();
            this._spiritSkillWindow.show();
            this._spiritSkillWindow.activate();
        } else {
            _Scene_Battle_onEnemyCancel.call(this);
        }
    };

    const _Scene_Battle_onActorCancel = Scene_Battle.prototype.onActorCancel;
    Scene_Battle.prototype.onActorCancel = function() {
        const actor = BattleManager.actor();
        if (actor && actor._isSpiritPhase) {
            this._actorWindow.hide();
            this._spiritSkillWindow.show();
            this._spiritSkillWindow.activate();
        } else {
            _Scene_Battle_onActorCancel.call(this);
        }
    };

})();