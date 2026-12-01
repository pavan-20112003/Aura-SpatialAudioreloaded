package com.aura.spatialaudio.player

import com.aura.spatialaudio.library.SongItem

data class QueueSnapshot(
    val items: List<SongItem>,
    val currentIndex: Int
)

/**
 * Pure JVM-testable queue transform helpers matching Media3 ExoPlayer playlist operations.
 */
object QueueTransform {

    fun moveItem(items: List<SongItem>, currentIndex: Int, fromIndex: Int, toIndex: Int): QueueSnapshot {
        if (fromIndex !in items.indices || toIndex !in items.indices || fromIndex == toIndex) {
            return QueueSnapshot(items, currentIndex)
        }
        val mutable = items.toMutableList()
        val moved = mutable.removeAt(fromIndex)
        mutable.add(toIndex, moved)

        val nextIndex = when (currentIndex) {
            fromIndex -> toIndex
            in (fromIndex + 1)..toIndex -> currentIndex - 1
            in toIndex until fromIndex -> currentIndex + 1
            else -> currentIndex
        }
        return QueueSnapshot(mutable, nextIndex)
    }

    fun removeItem(items: List<SongItem>, currentIndex: Int, removeIndex: Int): QueueSnapshot {
        if (removeIndex !in items.indices) return QueueSnapshot(items, currentIndex)
        val mutable = items.toMutableList()
        mutable.removeAt(removeIndex)
        if (mutable.isEmpty()) return QueueSnapshot(emptyList(), -1)
        val nextIndex = when {
            removeIndex < currentIndex -> currentIndex - 1
            currentIndex >= mutable.size -> mutable.lastIndex
            else -> currentIndex
        }
        return QueueSnapshot(mutable, nextIndex)
    }

    fun insertPlayNext(items: List<SongItem>, currentIndex: Int, song: SongItem): Pair<QueueSnapshot, Int> {
        val insertIdx = if (items.isEmpty() || currentIndex < 0) 0 else (currentIndex + 1).coerceAtMost(items.size)
        val mutable = items.toMutableList()
        mutable.add(insertIdx, song)
        val nextCurrent = if (currentIndex < 0) 0 else currentIndex
        return QueueSnapshot(mutable, nextCurrent) to insertIdx
    }
}
