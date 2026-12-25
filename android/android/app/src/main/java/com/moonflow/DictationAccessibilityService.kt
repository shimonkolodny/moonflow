package com.moonflow

import android.accessibilityservice.AccessibilityService
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Bundle
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * Injects the finished cleaned dictation text into whatever editable field the user is typing in.
 */
class DictationAccessibilityService : AccessibilityService() {

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // Event-driven updates are not needed; we query rootInActiveWindow on demand when dictation finishes.
    }

    override fun onInterrupt() {}

    override fun onDestroy() {
        if (instance === this) instance = null
        super.onDestroy()
    }

    fun insertTextIntoFocusedField(text: String): Boolean {
        if (text.isEmpty()) return false
        val root = rootInActiveWindow ?: return copyToClipboardFallback(text)
        val target = root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)
            ?: findFirstEditable(root)
            ?: return copyToClipboardFallback(text)

        val current = target.text?.toString().orEmpty()
        val selStart = target.textSelectionStart.takeIf { it >= 0 } ?: current.length
        val selEnd = target.textSelectionEnd.takeIf { it >= 0 } ?: selStart
        val safeStart = selStart.coerceIn(0, current.length)
        val safeEnd = selEnd.coerceIn(safeStart, current.length)

        val merged = buildString {
            append(current.substring(0, safeStart))
            if (safeStart > 0 && !current[safeStart - 1].isWhitespace() && !text[0].isWhitespace()) {
                append(' ')
            }
            append(text)
            append(current.substring(safeEnd))
        }

        val args = Bundle().apply {
            putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, merged)
        }
        val setOk = target.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
        if (setOk) {
            return true
        }

        // Fallback: copy to clipboard and invoke ACTION_PASTE
        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        val previous = cm.primaryClip
        cm.setPrimaryClip(ClipData.newPlainText("Moonflow", text))
        val pasted = target.performAction(AccessibilityNodeInfo.ACTION_PASTE)
        if (pasted && previous != null) {
            cm.setPrimaryClip(previous)
        }
        return pasted
    }

    private fun copyToClipboardFallback(text: String): Boolean {
        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText("Moonflow", text))
        return false
    }

    private fun findFirstEditable(node: AccessibilityNodeInfo?): AccessibilityNodeInfo? {
        if (node == null) return null
        if (node.isEditable && node.isFocused) return node
        for (i in 0 until node.childCount) {
            val found = findFirstEditable(node.getChild(i))
            if (found != null) return found
        }
        return null
    }

    companion object {
        @Volatile
        var instance: DictationAccessibilityService? = null
            private set

        val isConnected: Boolean
            get() = instance != null
    }
}
